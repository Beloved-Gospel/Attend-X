// src/routes/(app)/dashboard/+page.server.ts
//
// Student dashboard data. Full profile details live on /profile; this loads only
// what the dashboard shows: display name, level, role, registered courses, Sabify
// link and face status.
//
// Students, course reps and assistant course reps use this page. Every other role
// is sent to its own home (see homePathForRole in $lib/roles).
//
// ORDER OF WORK
//   1. AttendX database first: the student, their registered courses and their
//      face-check history. This alone can render the page.
//   2. Sabify second, as enrichment only: a fresh profile (name / level /
//      department) and, only when the database can't say, the face status.
//
// Registered courses come from AttendX's course_enrollment table, scoped to the
// student's current session by $lib/server/studentCourses (level and department
// are not applied by default). Students refresh them from /courses-reg, which
// syncs with Sabify.
//
// CACHING: the registered-course list, the Sabify profile and the face flag come from
// $lib/server/cache/reads (see the bump points listed there). The user row itself is NOT cached:
// it holds the password hash and Sabify tokens, and it is a single primary-key lookup.
//
// Face enrolment is owned by Sabify. The dashboard never uses local biometric data.

import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { requireAuth } from '$lib/server/guards';
import { getDbClient } from '$lib/server/db';
import { user } from '$lib/server/db/schema';
import { decryptData } from '$lib/server/encryption';
import { scopeCourses, syncAcademicProfile } from '$lib/server/studentCourses';
import {
	cachedFaceEnrolled,
	cachedRegisteredCourses,
	cachedSabifyProfile
} from '$lib/server/cache/reads';
import { homePathForRole, isStudentRole } from '$lib/roles';
import { eq } from 'drizzle-orm';
import { env } from '$env/dynamic/private';

const SABIFY_BASE_URL = env.SABIFY_BASE_URL;

/** How many courses the dashboard card lists (the full list is on /courses). */
const COURSE_PREVIEW_LIMIT = 6;

function safeDecrypt(value: string | null | undefined): string {
	if (value == null || value === '') return '';
	try {
		return decryptData(value);
	} catch {
		return value;
	}
}

function buildName(parts: {
	surName?: string | null;
	firstName?: string | null;
	otherName?: string | null;
	fallback?: string;
}): string {
	const joined = [parts.surName, parts.firstName, parts.otherName].filter(Boolean).join(' ').trim();
	return joined || parts.fallback || '';
}

export const load: PageServerLoad = async (event) => {
	const sessionUser = await requireAuth(event);
	const db = await getDbClient();

	// ── 1. DATABASE FIRST ────────────────────────────────────────────────────
	const [dbUser] = await db.select().from(user).where(eq(user.id, sessionUser.id)).limit(1);

	if (!dbUser) {
		throw redirect(303, '/signin');
	}

	// Only student-type roles (student, course_rep, assistant_course_rep) belong here.
	// Owner / admin / lecturer go to their own home; spend no queries or Sabify calls on them.
	if (!isStudentRole(dbUser.role)) {
		throw redirect(303, homePathForRole(dbUser.role));
	}

	// The three reads below are independent, so they run together. All of them are cached.
	//   - face flag: past results first, Sabify only when the history can't prove an enrolment
	//   - Sabify profile: enrichment only, a miss is never cached
	const [registered, sabify, faceEnrolled] = await Promise.all([
		cachedRegisteredCourses(dbUser.id),
		dbUser.sabifyApiToken
			? cachedSabifyProfile(dbUser.id, dbUser.sabifyApiToken)
			: Promise.resolve(null),
		// true / false, null = unknown (the UI stays quiet instead of nagging).
		dbUser.role === 'student' ? cachedFaceEnrolled(dbUser.id) : Promise.resolve(null)
	]);

	// ── 2. SABIFY SECOND (enrichment only) ───────────────────────────────────

	// Sabify owns the academic profile: keep level / department / college fresh in
	// the user row so /courses and any level / department scoping can rely on them.
	await syncAcademicProfile(
		db,
		dbUser.id,
		{ level: dbUser.level, department: dbUser.department, college: dbUser.college },
		sabify
	);

	const level = sabify?.level != null ? String(sabify.level) : (dbUser.level ?? null);
	const department = sabify?.department?.trim() || dbUser.department || null;

	// Scope the registered courses (already loaded from the DB) to the student's
	// current session, using the freshest level / department.
	const scoped = scopeCourses(registered, { level, department });

	// Local decrypted baseline
	const localSur = safeDecrypt(dbUser.surname);
	const localFirst = safeDecrypt(dbUser.firstname);
	const localName =
		safeDecrypt(dbUser.name) ||
		buildName({ firstName: localFirst, surName: localSur, fallback: dbUser.email });

	// Prefer Sabify identity when available
	const firstname = sabify?.firstName ?? localFirst;
	const name =
		sabify && (sabify.surName || sabify.firstName)
			? buildName({
					surName: sabify.surName,
					firstName: sabify.firstName,
					otherName: sabify.otherName,
					fallback: localName
				})
			: localName;

	const profile = {
		name,
		firstname,
		role: dbUser.role,
		level,
		faceEnrolled,
		sabifyUrl: SABIFY_BASE_URL ?? null,
		hasSabifyLinked: !!dbUser.sabifyApiToken
	};

	return {
		profile,
		courseCount: scoped.courses.length,
		courses: scoped.courses.slice(0, COURSE_PREVIEW_LIMIT).map((c) => ({
			id: c.id,
			code: c.code,
			title: c.title,
			creditUnits: c.creditUnits
		}))
	};
};