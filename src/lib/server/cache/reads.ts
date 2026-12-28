// src/lib/server/cache/reads.ts (AttendX)
//
// Cached reads used by the student pages, so a page server never builds a cache key by hand and
// every bump point is documented in one place.
//
//   cachedRegisteredCourses  'academics'  bumped: sync confirmed (courses-reg), a lecturer
//                                         unenrols a student or deletes a course (lecturer/*)
//   cachedStudentTimetable   'timetable'  bumped: slots added / edited / moved / deleted or synced
//                                         (timetable), sync confirmed (courses-reg), unenrol / course
//                                         delete (lecturer/*)
//   cachedStudentHistory     'attendance' bumped: check-in recorded (api/face/return), lecturer
//                                         changes a record's status (lecturer/attendance/[sessionId])
//   cachedFaceEnrolled       'face'       bumped: a Sabify face result is stored (sabifyFace.ts);
//                                         the 60 s TTL covers enrolment done on Sabify itself
//   cachedSabifyProfile      'profile'    bumped: the Sabify API token changes (sabifySso.ts,
//                                         sabifyAuth.ts); Sabify-side edits are covered by the TTL
//   cachedSabifyCatalog      'catalog'    bumped: sync confirmed (courses-reg), token changes
//
// Everything cached here is JSON-safe. A Date would come back from a cache hit as a string, so
// dates are turned into ISO strings BEFORE they are cached (and revived after the read where a
// caller needs a real Date).
//
// Failures are never cached: loaders throw, and withCache() skips null / undefined results.
//
// SERVER-ONLY.

import { desc, eq } from 'drizzle-orm';
import { env } from '$env/dynamic/private';
import { getDbClient } from '$lib/server/db';
import {
	attendanceRecord,
	attendanceSession,
	course,
	courseEnrollment,
	courseLecture,
	faceVerification
} from '$lib/server/db/schema';
import { listRegisteredCourses, type RegisteredCourse } from '$lib/server/studentCourses';
import { listStudentTimetable } from '$lib/server/lectures';
import { fetchSabifyCatalog } from '$lib/server/sabifyCourses';
import { getFaceEnrolledFromSabify } from '$lib/server/sabifyFace';
import { userApiCache, API_TTL } from '$lib/server/cache/api-cache.js';

// ── Registered courses ────────────────────────────────────────────────────────

type CachedRegisteredCourse = Omit<RegisteredCourse, 'enrolledAt'> & { enrolledAt: string };

/**
 * The student's registered courses, unscoped (session / level / department scoping is applied
 * AFTER this, so a level or department change never needs a bump). Same shape as
 * listRegisteredCourses(), `enrolledAt` is a real Date again.
 */
export async function cachedRegisteredCourses(userId: string): Promise<RegisteredCourse[]> {
	const rows = await userApiCache<CachedRegisteredCourse[]>({
		userId,
		domain: 'academics',
		parts: 'registered',
		ttlSeconds: API_TTL.ACADEMICS,
		load: async () => {
			const rows = await listRegisteredCourses(await getDbClient(), userId);
			return rows.map((r) => ({ ...r, enrolledAt: r.enrolledAt.toISOString() }));
		}
	});
	return rows.map((r) => ({ ...r, enrolledAt: new Date(r.enrolledAt) }));
}

// ── Timetable ─────────────────────────────────────────────────────────────────

/** Slots, enrollments and lecture counts for /timetable. The week dates are NOT part of this. */
export function cachedStudentTimetable(userId: string) {
	return userApiCache({
		userId,
		domain: 'timetable',
		parts: 'student',
		ttlSeconds: API_TTL.TIMETABLE,
		load: async () => {
			const db = await getDbClient();

			const [slots, enrollments, lectureRows] = await Promise.all([
				listStudentTimetable(userId),
				db
					.select({
						enrollmentId: courseEnrollment.id,
						courseId: course.id,
						code: course.courseCode,
						title: course.courseTitle,
						sabifyCourseId: course.sabifyCourseId,
						manuallyOverridden: courseEnrollment.manuallyOverridden
					})
					.from(courseEnrollment)
					.innerJoin(course, eq(courseEnrollment.courseId, course.id))
					.where(eq(courseEnrollment.studentId, userId))
					.orderBy(course.courseCode),
				db
					.select({ enrollmentId: courseLecture.enrollmentId })
					.from(courseLecture)
					.innerJoin(courseEnrollment, eq(courseLecture.enrollmentId, courseEnrollment.id))
					.where(eq(courseEnrollment.studentId, userId))
			]);

			const lectureCounts: Record<string, number> = {};
			for (const row of lectureRows) {
				lectureCounts[row.enrollmentId] = (lectureCounts[row.enrollmentId] ?? 0) + 1;
			}

			return { slots, enrollments, lectureCounts };
		}
	});
}

// ── Attendance history ────────────────────────────────────────────────────────

/**
 * Every record the student has, newest first, plus the summary. `date` is an ISO string (the page
 * already does `new Date(record.date)`). Throws on a database error, so a failure is never cached;
 * the page keeps its own try / catch around the call.
 */
export function cachedStudentHistory(userId: string) {
	return userApiCache({
		userId,
		domain: 'attendance',
		parts: 'history',
		ttlSeconds: API_TTL.ATTENDANCE,
		// A very long history is not worth holding in memory; it is just loaded each time.
		maxBytes: 500_000,
		load: async () => {
			const db = await getDbClient();
			const rows = await db
				.select({
					id: attendanceRecord.id,
					date: attendanceRecord.checkedInAt,
					status: attendanceRecord.status,
					courseName: attendanceSession.courseTitle,
					courseCode: attendanceSession.courseCode
				})
				.from(attendanceRecord)
				.innerJoin(attendanceSession, eq(attendanceRecord.attendanceSessionId, attendanceSession.id))
				.where(eq(attendanceRecord.studentId, userId))
				.orderBy(desc(attendanceRecord.checkedInAt));

			const records = rows.map((r) => ({ ...r, date: r.date ? r.date.toISOString() : null }));

			const totalClasses = records.length;
			const presentCount = records.filter(
				(r) => r.status === 'present' || r.status === 'late'
			).length;
			const attendanceRate =
				totalClasses > 0 ? Math.round((presentCount / totalClasses) * 100) : 100;

			return { records, stats: { totalClasses, presentCount, attendanceRate } };
		}
	});
}

// ── Face enrolment flag ───────────────────────────────────────────────────────

// Sabify results (lower-cased) that can only happen when a face is on file.
const ENROLLED_RESULTS = new Set(['match', 'no_match', 'liveness_failed']);

async function faceEnrolledFromHistory(userId: string): Promise<true | null> {
	try {
		const db = await getDbClient();
		const rows = await db
			.select({ status: faceVerification.status })
			.from(faceVerification)
			.where(eq(faceVerification.userId, userId))
			.orderBy(desc(faceVerification.createdAt))
			.limit(25);

		return rows.some((r) => ENROLLED_RESULTS.has(r.status.toLowerCase())) ? true : null;
	} catch (err) {
		console.error('[face] history lookup failed:', err);
		return null;
	}
}

/**
 * true / false = known, null = Sabify could not say (null is never cached, so it is retried on
 * the next load). The past-results check runs first and only falls through to Sabify when it
 * cannot prove an enrolment.
 */
export function cachedFaceEnrolled(userId: string) {
	return userApiCache<boolean | null>({
		userId,
		domain: 'face',
		parts: 'enrolled',
		ttlSeconds: API_TTL.FACE_STATUS,
		load: async () => (await faceEnrolledFromHistory(userId)) ?? (await getFaceEnrolledFromSabify(userId))
	});
}

// ── Sabify (external HTTP) ────────────────────────────────────────────────────

/** What Sabify's GET /api/v1/me returns. Dashboard and profile both read from this one copy. */
export interface SabifyMe {
	id: string;
	surName?: string | null;
	firstName?: string | null;
	otherName?: string | null;
	email?: string | null;
	avatar?: string | null;
	role?: string | null;
	matricNumber?: string | null;
	jambRegNo?: string | null;
	bio?: string | null;
	dateOfBirth?: string | null;
	state?: string | null;
	lga?: string | null;
	address?: string | null;
	level?: number | string | null;
	department?: string | null;
	college?: string | null;
	university?: string | null;
	universityAbbr?: string | null;
}

async function fetchSabifyMe(token: string, timeoutMs: number): Promise<SabifyMe | null> {
	const base = env.SABIFY_BASE_URL;
	if (!base || !token) return null;
	try {
		const res = await fetch(new URL('/api/v1/me', base), {
			headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
			signal: AbortSignal.timeout(timeoutMs)
		});
		if (!res.ok) {
			console.error('[sabify-me] /api/v1/me failed:', res.status, await res.text());
			return null;
		}
		return (await res.json()) as SabifyMe;
	} catch (err) {
		console.error('[sabify-me] /api/v1/me error:', err);
		return null;
	}
}

/**
 * The student's Sabify profile. null (token missing, Sabify down, timeout) is never cached.
 * The token itself is not part of the cached value or the key; it is only used to load.
 * SECURITY: this holds personal details (date of birth, address). Keep it in the per-process
 * memory client, or think again before moving the cache to a shared store.
 */
export function cachedSabifyProfile(userId: string, token: string, timeoutMs = 5000) {
	return userApiCache<SabifyMe | null>({
		userId,
		domain: 'profile',
		parts: 'sabify-me',
		ttlSeconds: API_TTL.PROFILE,
		load: () => fetchSabifyMe(token, timeoutMs)
	});
}

/**
 * Sabify registrations + timetable (two HTTP calls). Used by the READ-ONLY views (the /courses-reg
 * diff, the /courses metadata fill). Confirming a sync must call fetchSabifyCatalog directly so
 * it acts on live data. An empty catalogue is not cached: it is far more likely a hiccup than the truth.
 */
export function cachedSabifyCatalog(userId: string, token: string) {
	return userApiCache({
		userId,
		domain: 'catalog',
		parts: 'sabify',
		ttlSeconds: API_TTL.CATALOG,
		load: () => fetchSabifyCatalog(token, userId),
		shouldCache: (c) => c.courses.length > 0
	});
}