// INTENDED PATH: src/routes/(app)/courses/+page.server.ts
//
// The student's registered courses.
//   1. AttendX database first (via $lib/server/studentCourses).
//   2. Sabify only if some DB rows are missing session / semester details, with
//      a short timeout so a slow Sabify never holds the page up.
//   3. Scope to the current session, level and department.
// Students refresh their courses from /courses-reg.
//
// CACHING: the registered list and the Sabify catalogue (read only to fill gaps) are cached in
// $lib/server/cache/reads. The scope (session / level / department / semester) is applied after
// the cache, so the URL filters never create extra cache entries.

import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getDbClient } from '$lib/server/db';
import { user } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';
import { cachedRegisteredCourses, cachedSabifyCatalog } from '$lib/server/cache/reads';
import {
	needsSabifyMetadata,
	applySabifyMeta,
	scopeCourses,
	type SabifyCourseMeta
} from '$lib/server/studentCourses';

type SemesterKey = 'all' | '1' | '2';

const SABIFY_TIMEOUT_MS = 5000;

/** Resolves to null on error or when `ms` runs out. */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
	return Promise.race([
		promise.catch(() => null),
		new Promise<null>((resolve) => setTimeout(() => resolve(null), ms))
	]);
}

export const load: PageServerLoad = async ({ locals, url }) => {
	if (!locals.user) throw redirect(303, '/signin');

	const userId = locals.user.id;
	const db = await getDbClient();

	// ── 1. Database first ────────────────────────────────────────────────────
	const [dbUser] = await db
		.select({
			level: user.level,
			department: user.department,
			sabifyApiToken: user.sabifyApiToken
		})
		.from(user)
		.where(eq(user.id, userId))
		.limit(1);

	let registered = await cachedRegisteredCourses(userId);

	// ── 2. Sabify, only to fill gaps the DB can't ────────────────────────────
	if (dbUser?.sabifyApiToken && needsSabifyMetadata(registered)) {
		const catalog = await withTimeout(
			// If this times out the load keeps running and fills the cache for the next visit.
			cachedSabifyCatalog(userId, dbUser.sabifyApiToken),
			SABIFY_TIMEOUT_MS
		);

		if (catalog) {
			const meta = new Map<string, SabifyCourseMeta>();
			for (const c of catalog.courses) {
				meta.set(c.id, {
					sessionId: c.sessionId ?? null,
					sessionName: c.sessionName ?? null,
					semesterType: c.semesterType ?? null,
					semester: c.semester ?? null,
					creditUnits: c.creditUnits ?? null
				});
			}
			registered = applySabifyMeta(registered, meta);
		}
	}

	// ── 3. Scope: current session + level + department ───────────────────────
	const semesterParam = url.searchParams.get('semester');
	const selectedSemester: SemesterKey =
		semesterParam === '1' || semesterParam === '2' ? semesterParam : 'all';

	const result = scopeCourses(
		registered,
		{ level: dbUser?.level, department: dbUser?.department },
		{
			session: url.searchParams.get('session') || undefined,
			semesterType: selectedSemester === 'all' ? null : (Number(selectedSemester) as 1 | 2),
			orderBy: 'recent'
		}
	);

	const courses = result.courses.map((c) => {
		const semester: '1' | '2' | 'unknown' =
			c.semesterType === 1 ? '1' : c.semesterType === 2 ? '2' : 'unknown';
		return {
			id: c.id,
			code: c.code,
			title: c.title,
			department: c.department,
			level: c.level,
			sabifyCourseId: c.sabifyCourseId,
			enrolledAt: c.enrolledAt.toISOString(),
			semester,
			semesterType: c.semesterType,
			sessionId: c.sessionId,
			sessionName: c.sessionName,
			creditUnits: c.creditUnits
		};
	});

	return {
		courses,
		totalCount: result.totalCount,
		sessions: result.sessions,
		selectedSessionId: result.selectedSessionId,
		selectedSemester,
		currentSessionName:
			result.selectedSessionId === 'all'
				? 'All sessions'
				: (result.sessions.find((s) => s.id === result.selectedSessionId)?.name ??
					'Current session'),
		hasSabifyToken: !!dbUser?.sabifyApiToken
	};
};