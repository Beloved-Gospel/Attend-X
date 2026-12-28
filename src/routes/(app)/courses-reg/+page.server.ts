// src/routes/(app)/courses-reg/+page.server.ts
// Sabify → AttendX course sync
// Resolves institutionId from Sabify /api/v1/me when missing; skips DB writes if still null.
// On 401/403: silent OAuth refresh (via sabifyCourses) then soft "Reconnect" if refresh fails.

import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getDbClient } from '$lib/server/db';
import { course, courseEnrollment, user } from '$lib/server/db/schema';
import { eq, and } from 'drizzle-orm';
import {
	fetchSabifyCatalog,
	SabifyAuthError,
	type SabifyCourse,
	type SabifyTimetableSlot
} from '$lib/server/sabifyCourses';
import {
	ensureLocalCourseFromSabify,
	replaceEnrollmentLectures,
	type LectureInput,
	validateLecture
} from '$lib/server/lectures';
import { ensureUserInstitutionFromSabify } from '$lib/server/resolveInstitution';
import { bumpUserApi } from '$lib/server/cache/api-cache';
import { cachedSabifyCatalog } from '$lib/server/cache/reads';

export type SyncStatus = 'synced' | 'new' | 'removed' | 'updated';

export type SyncRow = {
	status: SyncStatus;
	sabifyCourseId: string | null;
	attendxCourseId: string | null;
	code: string;
	title: string;
	sabifyTitle: string | null;
	creditUnits: number | null;
	level: number | null;
	department: string | null;
	semesterType: number | null;
	semester: string | null;
	sessionId: string | null;
	sessionName: string | null;
	lectureCount: number;
	suggestedLectures: Array<{
		lecturerName: string;
		hall: string;
		dayOfWeek: number;
		startTime: string;
		endTime: string;
	}>;
};

function slotsToSuggested(slots: SabifyTimetableSlot[]) {
	return slots
		.filter((s) => s.lecturerName || s.venue)
		.map((s) => ({
			lecturerName: (s.lecturerName ?? 'TBA').trim(),
			hall: s.venue ?? '',
			dayOfWeek: s.dayOfWeek,
			startTime: s.startTime,
			endTime: s.endTime
		}));
}

function buildDiff(
	sabify: SabifyCourse[],
	local: Array<{
		id: string;
		code: string;
		title: string;
		sabifyCourseId: string | null;
	}>,
	timetableByCourseId: Record<string, SabifyTimetableSlot[]>
): SyncRow[] {
	const bySabifyId = new Map(
		local.filter((n) => n.sabifyCourseId).map((n) => [n.sabifyCourseId!, n])
	);
	const byCode = new Map(local.map((n) => [n.code.toUpperCase(), n]));
	const seenLocal = new Set<string>();
	const rows: SyncRow[] = [];

	for (const s of sabify) {
		const match =
			(s.id && bySabifyId.get(s.id)) || byCode.get(s.code.toUpperCase()) || null;
		const suggested = slotsToSuggested(timetableByCourseId[s.id] ?? []);

		if (!match) {
			rows.push({
				status: 'new',
				sabifyCourseId: s.id,
				attendxCourseId: null,
				code: s.code,
				title: s.title,
				sabifyTitle: s.title,
				creditUnits: s.creditUnits,
				level: s.level,
				department: s.department,
				semesterType: s.semesterType,
				semester: s.semester,
				sessionId: s.sessionId,
				sessionName: s.sessionName,
				lectureCount: 0,
				suggestedLectures: suggested
			});
			continue;
		}

		seenLocal.add(match.id);
		const titleChanged =
			match.title.trim().toLowerCase() !== s.title.trim().toLowerCase();
		const linkMissing = !match.sabifyCourseId;
		rows.push({
			status: titleChanged || linkMissing ? 'updated' : 'synced',
			sabifyCourseId: s.id,
			attendxCourseId: match.id,
			code: s.code,
			title: s.title,
			sabifyTitle: s.title,
			creditUnits: s.creditUnits,
			level: s.level,
			department: s.department,
			semesterType: s.semesterType,
			semester: s.semester,
			sessionId: s.sessionId,
			sessionName: s.sessionName,
			lectureCount: suggested.length,
			suggestedLectures: suggested
		});
	}

	for (const n of local) {
		if (seenLocal.has(n.id)) continue;
		if (!n.sabifyCourseId) continue;
		rows.push({
			status: 'removed',
			sabifyCourseId: n.sabifyCourseId,
			attendxCourseId: n.id,
			code: n.code,
			title: n.title,
			sabifyTitle: null,
			creditUnits: null,
			level: null,
			department: null,
			semesterType: null,
			semester: null,
			sessionId: null,
			sessionName: null,
			lectureCount: 0,
			suggestedLectures: []
		});
	}

	const order: Record<SyncStatus, number> = {
		new: 0,
		updated: 1,
		removed: 2,
		synced: 3
	};
	rows.sort(
		(a, b) => order[a.status] - order[b.status] || a.code.localeCompare(b.code)
	);
	return rows;
}

function filterRows(
	rows: SyncRow[],
	sessionId: string,
	semesterType: number | null
): SyncRow[] {
	return rows.filter((r) => {
		if (r.status === 'removed') return true;
		if (sessionId && r.sessionId && r.sessionId !== sessionId) return false;
		if (
			semesterType != null &&
			r.semesterType != null &&
			r.semesterType !== semesterType
		) {
			return false;
		}
		return true;
	});
}

export const load: PageServerLoad = async ({ locals, url }) => {
	if (!locals.user) throw redirect(303, '/signin');

	const userId = locals.user.id;
	const db = await getDbClient();

	const [dbUser] = await db
		.select({
			sabifyApiToken: user.sabifyApiToken,
			institutionId: user.institutionId
		})
		.from(user)
		.where(eq(user.id, userId))
		.limit(1);

	// Handshake / lazy resolve: attach institution from Sabify university if missing
	let institutionId = dbUser?.institutionId ?? null;
	if (!institutionId && dbUser?.sabifyApiToken) {
		institutionId = await ensureUserInstitutionFromSabify(userId, {
			institutionId: null,
			sabifyApiToken: dbUser.sabifyApiToken
		});
	}

	const hasSabifyToken = !!dbUser?.sabifyApiToken;
	let sabifyCourses: SabifyCourse[] = [];
	let timetableByCourseId: Record<string, SabifyTimetableSlot[]> = {};
	let sessions: Awaited<ReturnType<typeof fetchSabifyCatalog>>['sessions'] = [];
	let sabifyError: string | null = null;
	let sabifyNeedsReconnect = false;

	if (dbUser?.sabifyApiToken) {
		try {
			// Cached for a couple of minutes: changing the session / semester filter reloads this
			// page, and each reload used to make two HTTP calls to Sabify. Errors are not cached,
			// so SabifyAuthError still reaches the catch below. confirmSync always reads live.
			const catalog = await cachedSabifyCatalog(userId, dbUser.sabifyApiToken);
			sabifyCourses = catalog.courses;
			timetableByCourseId = catalog.timetableByCourseId;
			sessions = catalog.sessions;
			console.log(
				`[courses-reg] catalog=${sabifyCourses.length} sessions=${sessions.length} institutionId=${institutionId}`
			);
		} catch (err) {
			console.error('[courses-reg] catalog fetch failed:', err);
			if (err instanceof SabifyAuthError) {
				// Refresh also failed — keep user logged in to AttendX
				sabifyNeedsReconnect = true;
				sabifyError =
					'Your Sabify connection needs to be refreshed. Sign in with Sabify again to continue syncing courses.';
			} else {
				sabifyError = 'Could not reach Sabify. Try again in a moment.';
			}
		}
	}

	const enrollments = await db
		.select({
			courseId: course.id,
			code: course.courseCode,
			title: course.courseTitle,
			sabifyCourseId: course.sabifyCourseId
		})
		.from(courseEnrollment)
		.innerJoin(course, eq(courseEnrollment.courseId, course.id))
		.where(eq(courseEnrollment.studentId, userId));

	const local = enrollments.map((e) => ({
		id: e.courseId,
		code: e.code,
		title: e.title,
		sabifyCourseId: e.sabifyCourseId ?? null
	}));

	const sessionId = url.searchParams.get('session') || '';
	const semesterParam = url.searchParams.get('semester');
	const semesterType =
		semesterParam === '1' || semesterParam === '2' ? Number(semesterParam) : null;

	const allRows = buildDiff(sabifyCourses, local, timetableByCourseId);
	const fullCounts = {
		new: allRows.filter((r) => r.status === 'new').length,
		updated: allRows.filter((r) => r.status === 'updated').length,
		removed: allRows.filter((r) => r.status === 'removed').length,
		synced: allRows.filter((r) => r.status === 'synced').length
	};
	const pendingChanges =
		fullCounts.new + fullCounts.updated + fullCounts.removed;

	const rows = filterRows(allRows, sessionId, semesterType);
	const counts = {
		new: rows.filter((r) => r.status === 'new').length,
		updated: rows.filter((r) => r.status === 'updated').length,
		removed: rows.filter((r) => r.status === 'removed').length,
		synced: rows.filter((r) => r.status === 'synced').length
	};

	return {
		hasSabifyToken,
		sabifyError,
		sabifyNeedsReconnect,
		sessions,
		selectedSessionId: sessionId,
		selectedSemester:
			semesterParam === '1' || semesterParam === '2' ? semesterParam : 'all',
		rows,
		counts,
		pendingChanges,
		fullCounts,
		institutionId,
		needsInstitution: !institutionId,
		currentSessionName:
			sessions.find((s) => s.id === sessionId)?.name ??
			(sessionId ? 'Selected session' : 'All sessions')
	};
};

export const actions: Actions = {
	confirmSync: async ({ request, locals }) => {
		if (!locals.user) return fail(401, { error: 'Unauthorized' });

		const userId = locals.user.id;
		const db = await getDbClient();
		const formData = await request.formData();

		const [dbUser] = await db
			.select({
				sabifyApiToken: user.sabifyApiToken,
				institutionId: user.institutionId
			})
			.from(user)
			.where(eq(user.id, userId))
			.limit(1);

		if (!dbUser?.sabifyApiToken) {
			return fail(401, {
				error: 'Link your Sabify account first (sign in via Sabify SSO).'
			});
		}

		// Resolve institution from Sabify if still missing
		let institutionId = dbUser.institutionId;
		if (!institutionId) {
			institutionId = await ensureUserInstitutionFromSabify(userId, {
				institutionId: null,
				sabifyApiToken: dbUser.sabifyApiToken
			});
		}

		if (!institutionId) {
			return fail(400, {
				error:
					'Your university could not be linked to an AttendX institution yet. Complete Sabify profile university, or ask an admin to assign your institution.'
			});
		}

		let catalog;
		try {
			// Pass userId so silent refresh can run
			catalog = await fetchSabifyCatalog(dbUser.sabifyApiToken, userId);
		} catch (err) {
			console.error('[courses-reg] confirmSync catalog failed:', err);
			if (err instanceof SabifyAuthError) {
				return fail(401, {
					error:
						'Your Sabify connection needs to be refreshed. Sign in with Sabify again, then retry.',
					needsReconnect: true
				});
			}
			return fail(502, { error: 'Could not reach Sabify.' });
		}

		if (!catalog.courses.length) {
			return fail(400, {
				error: 'No course registrations found in Sabify right now.'
			});
		}

		let onlyIds: string[] | null = null;
		const rawIds = String(formData.get('courseIdsJson') ?? '');
		if (rawIds) {
			try {
				const parsed = JSON.parse(rawIds);
				if (Array.isArray(parsed) && parsed.length > 0) onlyIds = parsed.map(String);
			} catch {
				/* sync all from catalog when filter empty */
			}
		}

		let removeAttendxIds: string[] = [];
		try {
			const p = JSON.parse(String(formData.get('removeIdsJson') ?? '[]'));
			if (Array.isArray(p)) removeAttendxIds = p.map(String);
		} catch {
			/* ignore */
		}

		let added = 0;
		let updated = 0;
		let removed = 0;
		const errors: string[] = [];

		for (const s of catalog.courses) {
			if (onlyIds && !onlyIds.includes(s.id)) continue;

			try {
				const courseId = await ensureLocalCourseFromSabify({
					sabifyCourseId: s.id,
					code: s.code,
					title: s.title,
					department: s.department,
					level: s.level,
					institutionId,
					fallbackLecturerId: null,
					creditUnits: s.creditUnits,
					semesterType: s.semesterType,
					semester: s.semester,
					sessionId: s.sessionId,
					sessionName: s.sessionName
				});

				const [existing] = await db
					.select({ id: courseEnrollment.id })
					.from(courseEnrollment)
					.where(
						and(
							eq(courseEnrollment.studentId, userId),
							eq(courseEnrollment.courseId, courseId)
						)
					)
					.limit(1);

				const slots = catalog.timetableByCourseId[s.id] ?? [];
				const lectures: LectureInput[] = slots
					.filter((slot) => slot.lecturerName || slot.venue)
					.map((slot) => ({
						lecturerName: (slot.lecturerName ?? 'TBA').trim(),
						hall: slot.venue ?? null,
						dayOfWeek: slot.dayOfWeek,
						startTime: slot.startTime,
						endTime: slot.endTime
					}))
					.filter((l) => !validateLecture(l));

				if (!existing) {
					const [enrollment] = await db
						.insert(courseEnrollment)
						.values({ studentId: userId, courseId })
						.returning({ id: courseEnrollment.id });
					if (lectures.length > 0 && enrollment) {
						try {
							await replaceEnrollmentLectures(enrollment.id, lectures);
						} catch (lecErr) {
							console.error('[courses-reg] lecture write failed:', lecErr);
						}
					}
					added++;
				} else {
					if (lectures.length > 0) {
						try {
							await replaceEnrollmentLectures(existing.id, lectures);
						} catch (lecErr) {
							console.error('[courses-reg] lecture write failed:', lecErr);
						}
					}
					updated++;
				}
			} catch (err) {
				const msg = err instanceof Error ? err.message : String(err);
				console.error(`[courses-reg] ensure/enroll failed for ${s.code}:`, err);
				errors.push(`${s.code}: ${msg}`);
			}
		}

		for (const attendxCourseId of removeAttendxIds) {
			try {
				await db
					.delete(courseEnrollment)
					.where(
						and(
							eq(courseEnrollment.studentId, userId),
							eq(courseEnrollment.courseId, attendxCourseId)
						)
					);
				removed++;
			} catch (err) {
				console.error('[courses-reg] unenroll failed:', err);
			}
		}

		// Enrollments, course rows and lecture slots may all have changed, and the diff on this
		// page must now be computed against Sabify again.
		await bumpUserApi(userId, 'academics', 'timetable', 'catalog');

		if (added === 0 && updated === 0 && removed === 0 && errors.length > 0) {
			return fail(500, {
				error: `Sync failed: ${errors.slice(0, 3).join(' | ')}`
			});
		}

		return {
			success: true,
			added,
			updated,
			removed,
			...(errors.length ? { warning: errors.slice(0, 3).join(' | ') } : {})
		};
	}
};