// src/routes/(app)/timetable/+page.server.ts
// AttendX student timetable — Sabify is the default source of truth.
// Lecturers can add / edit / delete / move slots; doing so locks the enrollment
// from future Sabify overwrites (manuallyOverridden = true on course_enrollment).
// Students are read-only — Sabify sync is their only mutation.
//
// CACHING: slots, enrollments and lecture counts come from cachedStudentTimetable() (reads.ts).
// Every action that writes lecture slots or the manuallyOverridden flag bumps the 'timetable'
// stamp AFTER its last write. The week start / end dates are computed per request, not cached.

import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { eq, and } from 'drizzle-orm';
import { getDbClient } from '$lib/server/db';
import { courseEnrollment, course, user, courseLecture } from '$lib/server/db/schema';
import {
	replaceEnrollmentLectures,
	checkUserConflicts,
	formatConflictMessage,
	findConflicts,
	type LectureInput,
	validateLecture
} from '$lib/server/lectures';
import { fetchSabifyCatalog } from '$lib/server/sabifyCourses';
import { bumpUserApi } from '$lib/server/cache/api-cache';
import { cachedStudentTimetable } from '$lib/server/cache/reads';

const WEEK_DAYS = [
	'MONDAY',
	'TUESDAY',
	'WEDNESDAY',
	'THURSDAY',
	'FRIDAY',
	'SATURDAY',
	'SUNDAY'
] as const;

type PublicDay = (typeof WEEK_DAYS)[number];

const JS_TO_DAY: Record<number, PublicDay> = {
	0: 'SUNDAY',
	1: 'MONDAY',
	2: 'TUESDAY',
	3: 'WEDNESDAY',
	4: 'THURSDAY',
	5: 'FRIDAY',
	6: 'SATURDAY'
};

const DAY_TO_JS: Record<PublicDay, number> = {
	SUNDAY: 0,
	MONDAY: 1,
	TUESDAY: 2,
	WEDNESDAY: 3,
	THURSDAY: 4,
	FRIDAY: 5,
	SATURDAY: 6
};

function hhmmToMinutes(t: string): number {
	const [h, m] = t.split(':').map(Number);
	return h * 60 + m;
}

function minutesToHHMM(mins: number): string {
	const h = Math.floor(mins / 60);
	const m = mins % 60;
	return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function isLecturer(role: string) {
	return role === 'lecturer';
}

export const load: PageServerLoad = async ({ locals }) => {
	const userId  = locals.user!.id;
	const role    = locals.user!.role;
	const canEdit = isLecturer(role);

	const db    = await getDbClient();
	const { slots, enrollments, lectureCounts } = await cachedStudentTimetable(userId);

	const registeredCourses = enrollments.map((e) => ({
		id:                 e.courseId,
		code:               e.code,
		title:              e.title,
		enrollmentId:       e.enrollmentId,
		sabifyCourseId:     e.sabifyCourseId,
		lectureCount:       lectureCounts[e.enrollmentId] ?? 0,
		manuallyOverridden: e.manuallyOverridden
	}));

	const entries = slots.map((s) => ({
		id:           s.id!,
		courseId:     s.courseId,
		enrollmentId: s.enrollmentId!,
		day:          JS_TO_DAY[s.dayOfWeek],
		dayOfWeek:    s.dayOfWeek,
		startMinutes: hhmmToMinutes(s.startTime),
		endMinutes:   hhmmToMinutes(s.endTime),
		startTime:    s.startTime,
		endTime:      s.endTime,
		venue:        s.hall,
		lecturerName: s.lecturerName,
		type:         'LECTURE' as const,
		course:       { id: s.courseId, code: s.code, title: s.title }
	}));

	const byDay: Record<string, typeof entries> = Object.fromEntries(
		WEEK_DAYS.map((d) => [d, [] as typeof entries])
	);
	for (const e of entries) byDay[e.day]?.push(e);
	for (const d of WEEK_DAYS) byDay[d].sort((a, b) => a.startMinutes - b.startMinutes);

	const conflicts = findConflicts(
		slots.map((s) => ({
			lecturerName: s.lecturerName,
			hall:         s.hall,
			dayOfWeek:    s.dayOfWeek,
			startTime:    s.startTime,
			endTime:      s.endTime,
			code:         s.code,
			title:        s.title
		})),
		[]
	);

	const [userRow] = await db
		.select({ sabifyApiToken: user.sabifyApiToken })
		.from(user)
		.where(eq(user.id, userId))
		.limit(1);

	const weekStart = new Date();
	const day  = weekStart.getDay();
	const diff = (day === 0 ? -6 : 1) - day;
	weekStart.setDate(weekStart.getDate() + diff);
	weekStart.setHours(0, 0, 0, 0);
	const weekEnd = new Date(weekStart);
	weekEnd.setDate(weekEnd.getDate() + 6);
	weekEnd.setHours(23, 59, 59, 999);

	return {
		weekStart:      weekStart.toISOString(),
		weekEnd:        weekEnd.toISOString(),
		days:           [...WEEK_DAYS],
		byDay,
		registeredCourses,
		isLecturer:     canEdit,
		lecturerNames:  [...new Set(entries.map((e) => e.lecturerName).filter(Boolean))].sort(),
		conflicts,
		hasSabifyToken: !!userRow?.sabifyApiToken
	};
};

export const actions: Actions = {
	/**
	 * Pull Sabify timetable into AttendX course_lecture rows.
	 * Skips enrollments locked by a lecturer (manuallyOverridden = true).
	 */
	syncFromSabify: async ({ locals }) => {
		const userId = locals.user!.id;
		const db     = await getDbClient();

		const [userRow] = await db
			.select({ sabifyApiToken: user.sabifyApiToken })
			.from(user)
			.where(eq(user.id, userId))
			.limit(1);

		if (!userRow?.sabifyApiToken) {
			return fail(401, { message: 'Link Sabify SSO first to sync timetable.' });
		}

		let catalog;
		try {
			catalog = await fetchSabifyCatalog(userRow.sabifyApiToken);
		} catch {
			return fail(502, { message: 'Could not reach Sabify.' });
		}

		const enrollments = await db
			.select({
				enrollmentId:       courseEnrollment.id,
				courseId:           course.id,
				code:               course.courseCode,
				title:              course.courseTitle,
				sabifyCourseId:     course.sabifyCourseId,
				manuallyOverridden: courseEnrollment.manuallyOverridden
			})
			.from(courseEnrollment)
			.innerJoin(course, eq(courseEnrollment.courseId, course.id))
			.where(eq(courseEnrollment.studentId, userId));

		let updated = 0;
		let skipped = 0;
		let locked  = 0;

		try {
			for (const enr of enrollments) {
				if (enr.manuallyOverridden) { locked++; continue; }

				const sabifyId = enr.sabifyCourseId;
				const slots =
					(sabifyId && catalog.timetableByCourseId[sabifyId]) ||
					Object.values(catalog.timetableByCourseId)
						.flat()
						.filter(
							(s) =>
								s.code?.toUpperCase() === enr.code.toUpperCase() ||
								s.courseId === sabifyId
						);

				if (!slots || slots.length === 0) { skipped++; continue; }

				const lectures: LectureInput[] = slots.map((s) => ({
					lecturerName: (s.lecturerName ?? 'TBA').trim(),
					hall:         s.venue ?? null,
					dayOfWeek:    s.dayOfWeek,
					startTime:    s.startTime,
					endTime:      s.endTime
				}));

				for (const l of lectures) {
					const err = validateLecture(l);
					if (err) return fail(400, { message: `${enr.code}: ${err}` });
				}

				await checkUserConflicts(
					userId,
					lectures.map((l) => ({ ...l, code: enr.code, title: enr.title })),
					{ ignoreCourseId: enr.courseId }
				);

				await replaceEnrollmentLectures(enr.enrollmentId, lectures);
				updated++;
			}
		} finally {
			// Some enrollments may already be rewritten even when a later one fails validation.
			if (updated > 0) await bumpUserApi(userId, 'timetable');
		}

		const parts: string[] = [];
		if (updated > 0) parts.push(`Synced ${updated} course(s) from Sabify.`);
		if (locked  > 0) parts.push(`${locked} course(s) skipped — manually set by a lecturer. Fix on Sabify first.`);
		if (updated === 0 && locked === 0) parts.push('No matching Sabify timetable slots for your enrolled courses.');

		return { success: true, action: 'syncFromSabify', updated, skipped, locked, message: parts.join(' ') };
	},

	/** Lecturer only: add a lecture slot and lock the enrollment. */
	addPersonal: async ({ request, locals }) => {
		const userId = locals.user!.id;
		if (!isLecturer(locals.user!.role)) return fail(403, { message: 'Only lecturers can add lecture slots.' });

		const db   = await getDbClient();
		const form = await request.formData();

		const courseId     = String(form.get('courseId')     ?? '');
		const dayPublic    = String(form.get('day')          ?? '') as PublicDay;
		const startMinutes = parseInt(String(form.get('startMinutes') ?? ''), 10);
		const endMinutes   = parseInt(String(form.get('endMinutes')   ?? ''), 10);
		const venue        = String(form.get('venue')        ?? '').trim() || null;
		const lecturerName = String(form.get('lecturerName') ?? '').trim() || 'TBA';

		if (!courseId || DAY_TO_JS[dayPublic] === undefined) return fail(400, { message: 'Invalid course or day.' });
		if (Number.isNaN(startMinutes) || Number.isNaN(endMinutes) || endMinutes <= startMinutes) return fail(400, { message: 'Invalid start/end time.' });

		const [enrollment] = await db
			.select({ id: courseEnrollment.id, code: course.courseCode, title: course.courseTitle })
			.from(courseEnrollment)
			.innerJoin(course, eq(courseEnrollment.courseId, course.id))
			.where(and(eq(courseEnrollment.studentId, userId), eq(courseEnrollment.courseId, courseId)))
			.limit(1);

		if (!enrollment) return fail(403, { message: 'You are not enrolled in this course.' });

		const existingLectures = await db.select().from(courseLecture).where(eq(courseLecture.enrollmentId, enrollment.id));

		const lecture: LectureInput = {
			lecturerName,
			hall:      venue,
			dayOfWeek: DAY_TO_JS[dayPublic],
			startTime: minutesToHHMM(startMinutes),
			endTime:   minutesToHHMM(endMinutes)
		};
		const err = validateLecture(lecture);
		if (err) return fail(400, { message: err });

		const all: LectureInput[] = [
			...existingLectures.map((l) => ({ lecturerName: l.lecturerName, hall: l.hall, dayOfWeek: l.dayOfWeek, startTime: l.startTime, endTime: l.endTime })),
			lecture
		];

		const conflicts = await checkUserConflicts(userId, all.map((l) => ({ ...l, code: enrollment.code, title: enrollment.title })), { ignoreCourseId: courseId });
		if (conflicts.length > 0) return fail(409, { message: formatConflictMessage(conflicts) });

		await replaceEnrollmentLectures(enrollment.id, all);
		await db.update(courseEnrollment).set({ manuallyOverridden: true }).where(eq(courseEnrollment.id, enrollment.id));

		await bumpUserApi(userId, 'timetable');
		return { success: true, action: 'addPersonal' };
	},

	/** Lecturer only: edit a lecture slot and lock the enrollment. */
	updatePersonal: async ({ request, locals }) => {
		const userId = locals.user!.id;
		if (!isLecturer(locals.user!.role)) return fail(403, { message: 'Only lecturers can edit lecture slots.' });

		const db   = await getDbClient();
		const form = await request.formData();

		const id           = String(form.get('id')           ?? '');
		const courseId     = String(form.get('courseId')     ?? '');
		const dayPublic    = String(form.get('day')          ?? '') as PublicDay;
		const startMinutes = parseInt(String(form.get('startMinutes') ?? ''), 10);
		const endMinutes   = parseInt(String(form.get('endMinutes')   ?? ''), 10);
		const venue        = String(form.get('venue')        ?? '').trim() || null;
		const lecturerName = String(form.get('lecturerName') ?? '').trim() || 'TBA';

		if (!id || !courseId || DAY_TO_JS[dayPublic] === undefined) return fail(400, { message: 'Invalid form data.' });

		const [enrollment] = await db
			.select({ id: courseEnrollment.id, code: course.courseCode, title: course.courseTitle })
			.from(courseEnrollment)
			.innerJoin(course, eq(courseEnrollment.courseId, course.id))
			.where(and(eq(courseEnrollment.studentId, userId), eq(courseEnrollment.courseId, courseId)))
			.limit(1);

		if (!enrollment) return fail(404, { message: 'Enrollment not found.' });

		const existingLectures = await db.select().from(courseLecture).where(eq(courseLecture.enrollmentId, enrollment.id));
		if (!existingLectures.some((l) => l.id === id)) return fail(404, { message: 'Lecture slot not found.' });

		const updated: LectureInput[] = existingLectures.map((l) =>
			l.id === id
				? { lecturerName, hall: venue, dayOfWeek: DAY_TO_JS[dayPublic], startTime: minutesToHHMM(startMinutes), endTime: minutesToHHMM(endMinutes) }
				: { lecturerName: l.lecturerName, hall: l.hall, dayOfWeek: l.dayOfWeek, startTime: l.startTime, endTime: l.endTime }
		);

		for (const l of updated) { const e = validateLecture(l); if (e) return fail(400, { message: e }); }

		const conflicts = await checkUserConflicts(userId, updated.map((l) => ({ ...l, code: enrollment.code, title: enrollment.title })), { ignoreCourseId: courseId });
		if (conflicts.length > 0) return fail(409, { message: formatConflictMessage(conflicts) });

		await replaceEnrollmentLectures(enrollment.id, updated);
		await db.update(courseEnrollment).set({ manuallyOverridden: true }).where(eq(courseEnrollment.id, enrollment.id));

		await bumpUserApi(userId, 'timetable');
		return { success: true, action: 'updatePersonal' };
	},

	/** Lecturer only: delete a lecture slot. Keeps lock after deletion. */
	deletePersonal: async ({ request, locals }) => {
		const userId = locals.user!.id;
		if (!isLecturer(locals.user!.role)) return fail(403, { message: 'Only lecturers can remove lecture slots.' });

		const db   = await getDbClient();
		const form = await request.formData();
		const id   = String(form.get('id') ?? '');
		if (!id) return fail(400, { message: 'Missing id.' });

		const [row] = await db
			.select({ lectureId: courseLecture.id, enrollmentId: courseLecture.enrollmentId })
			.from(courseLecture)
			.innerJoin(courseEnrollment, eq(courseLecture.enrollmentId, courseEnrollment.id))
			.where(and(eq(courseLecture.id, id), eq(courseEnrollment.studentId, userId)))
			.limit(1);

		if (!row) return fail(404, { message: 'Not found.' });

		const remaining = await db.select().from(courseLecture).where(eq(courseLecture.enrollmentId, row.enrollmentId));
		const keep = remaining
			.filter((l) => l.id !== id)
			.map((l) => ({ lecturerName: l.lecturerName, hall: l.hall, dayOfWeek: l.dayOfWeek, startTime: l.startTime, endTime: l.endTime }));

		await replaceEnrollmentLectures(row.enrollmentId, keep);
		await db.update(courseEnrollment).set({ manuallyOverridden: true }).where(eq(courseEnrollment.id, row.enrollmentId));

		await bumpUserApi(userId, 'timetable');
		return { success: true, action: 'deletePersonal', id };
	},

	/** Lecturer only: drag-move a lecture slot and lock the enrollment. */
	movePersonal: async ({ request, locals }) => {
		const userId = locals.user!.id;
		if (!isLecturer(locals.user!.role)) return fail(403, { message: 'Only lecturers can move lecture slots.' });

		const db   = await getDbClient();
		const form = await request.formData();

		const id           = String(form.get('id')  ?? '');
		const dayPublic    = String(form.get('day') ?? '') as PublicDay;
		const startMinutes = parseInt(String(form.get('startMinutes') ?? ''), 10);
		const endMinutes   = parseInt(String(form.get('endMinutes')   ?? ''), 10);

		if (!id || DAY_TO_JS[dayPublic] === undefined) return fail(400, { message: 'Invalid data.' });
		if (Number.isNaN(startMinutes) || Number.isNaN(endMinutes) || endMinutes <= startMinutes) return fail(400, { message: 'Invalid times.' });

		const [row] = await db
			.select({ lectureId: courseLecture.id, enrollmentId: courseLecture.enrollmentId, courseId: course.id, code: course.courseCode, title: course.courseTitle })
			.from(courseLecture)
			.innerJoin(courseEnrollment, eq(courseLecture.enrollmentId, courseEnrollment.id))
			.innerJoin(course, eq(courseEnrollment.courseId, course.id))
			.where(and(eq(courseLecture.id, id), eq(courseEnrollment.studentId, userId)))
			.limit(1);

		if (!row) return fail(404, { message: 'Not found.' });

		const existingLectures = await db.select().from(courseLecture).where(eq(courseLecture.enrollmentId, row.enrollmentId));

		const updated: LectureInput[] = existingLectures.map((l) =>
			l.id === id
				? { lecturerName: l.lecturerName, hall: l.hall, dayOfWeek: DAY_TO_JS[dayPublic], startTime: minutesToHHMM(startMinutes), endTime: minutesToHHMM(endMinutes) }
				: { lecturerName: l.lecturerName, hall: l.hall, dayOfWeek: l.dayOfWeek, startTime: l.startTime, endTime: l.endTime }
		);

		const conflicts = await checkUserConflicts(userId, updated.map((l) => ({ ...l, code: row.code, title: row.title })), { ignoreCourseId: row.courseId });
		if (conflicts.length > 0) return fail(409, { message: formatConflictMessage(conflicts) });

		await replaceEnrollmentLectures(row.enrollmentId, updated);
		await db.update(courseEnrollment).set({ manuallyOverridden: true }).where(eq(courseEnrollment.id, row.enrollmentId));

		await bumpUserApi(userId, 'timetable');
		return { success: true, action: 'movePersonal' };
	}
};