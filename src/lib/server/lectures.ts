// INTENDED PATH: src/lib/server/lectures.ts

import { getDbClient } from '$lib/server/db';
import { course, courseEnrollment, courseLecture } from '$lib/server/db/schema';
import { eq, and, or } from 'drizzle-orm';

const HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export type LectureInput = {
	lecturerName: string;
	hall?: string | null;
	dayOfWeek: number;
	startTime: string;
	endTime: string;
};

export type TimetableSlot = {
	id?: string;
	enrollmentId?: string;
	courseId: string;
	code: string;
	title: string;
	lecturerName: string;
	hall: string | null;
	dayOfWeek: number;
	startTime: string;
	endTime: string;
};

export type LectureConflict = {
	dayOfWeek: number;
	a: { code: string; title: string; startTime: string; endTime: string; lecturerName: string };
	b: { code: string; title: string; startTime: string; endTime: string; lecturerName: string };
};

export function validateLecture(input: LectureInput): string | null {
	if (!input.lecturerName?.trim()) return 'Lecturer name is required.';
	if (!Number.isInteger(input.dayOfWeek) || input.dayOfWeek < 0 || input.dayOfWeek > 6) {
		return 'Day must be 0 (Sunday) through 6 (Saturday).';
	}
	if (!input.startTime || !HHMM_RE.test(input.startTime)) {
		return 'Start time must be HH:MM (24h).';
	}
	if (!input.endTime || !HHMM_RE.test(input.endTime)) {
		return 'End time must be HH:MM (24h).';
	}
	if (input.endTime <= input.startTime) return 'End time must be after start time.';
	return null;
}

export function timesOverlap(
	startA: string,
	endA: string,
	startB: string,
	endB: string
): boolean {
	return startA < endB && startB < endA;
}

export function findConflicts(
	proposed: Array<LectureInput & { code: string; title: string }>,
	existing: TimetableSlot[],
	opts?: { ignoreCourseId?: string }
): LectureConflict[] {
	const conflicts: LectureConflict[] = [];
	const ignore = opts?.ignoreCourseId;

	for (let i = 0; i < proposed.length; i++) {
		for (let j = i + 1; j < proposed.length; j++) {
			const a = proposed[i];
			const b = proposed[j];
			if (a.dayOfWeek !== b.dayOfWeek) continue;
			if (!timesOverlap(a.startTime, a.endTime, b.startTime, b.endTime)) continue;
			conflicts.push({
				dayOfWeek: a.dayOfWeek,
				a: {
					code: a.code,
					title: a.title,
					startTime: a.startTime,
					endTime: a.endTime,
					lecturerName: a.lecturerName
				},
				b: {
					code: b.code,
					title: b.title,
					startTime: b.startTime,
					endTime: b.endTime,
					lecturerName: b.lecturerName
				}
			});
		}
	}

	const others = existing.filter((e) => !ignore || e.courseId !== ignore);

	for (const a of proposed) {
		for (const b of others) {
			if (a.dayOfWeek !== b.dayOfWeek) continue;
			if (!timesOverlap(a.startTime, a.endTime, b.startTime, b.endTime)) continue;
			conflicts.push({
				dayOfWeek: a.dayOfWeek,
				a: {
					code: a.code,
					title: a.title,
					startTime: a.startTime,
					endTime: a.endTime,
					lecturerName: a.lecturerName
				},
				b: {
					code: b.code,
					title: b.title,
					startTime: b.startTime,
					endTime: b.endTime,
					lecturerName: b.lecturerName
				}
			});
		}
	}

	return conflicts;
}

export function formatConflictMessage(conflicts: LectureConflict[]): string {
	if (conflicts.length === 0) return '';
	const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
	const lines = conflicts.slice(0, 5).map((c) => {
		return `${DAY[c.dayOfWeek]}: ${c.a.code} (${c.a.startTime}–${c.a.endTime}) overlaps ${c.b.code} (${c.b.startTime}–${c.b.endTime})`;
	});
	const more = conflicts.length > 5 ? ` (+${conflicts.length - 5} more)` : '';
	return `Timetable conflict${conflicts.length > 1 ? 's' : ''}: ${lines.join('; ')}${more}`;
}

export async function replaceEnrollmentLectures(
	enrollmentId: string,
	lectures: LectureInput[]
): Promise<void> {
	for (const lec of lectures) {
		const err = validateLecture(lec);
		if (err) throw new Error(err);
	}

	const db = await getDbClient();
	await db.delete(courseLecture).where(eq(courseLecture.enrollmentId, enrollmentId));
	if (lectures.length === 0) return;

	await db.insert(courseLecture).values(
		lectures.map((l) => ({
			enrollmentId,
			lecturerName: l.lecturerName.trim(),
			hall: l.hall?.trim() || null,
			dayOfWeek: l.dayOfWeek,
			startTime: l.startTime,
			endTime: l.endTime
		}))
	);
}

export async function listStudentTimetable(userId: string): Promise<TimetableSlot[]> {
	const db = await getDbClient();
	const rows = await db
		.select({
			lectureId: courseLecture.id,
			enrollmentId: courseEnrollment.id,
			courseId: course.id,
			code: course.courseCode,
			title: course.courseTitle,
			lecturerName: courseLecture.lecturerName,
			hall: courseLecture.hall,
			dayOfWeek: courseLecture.dayOfWeek,
			startTime: courseLecture.startTime,
			endTime: courseLecture.endTime
		})
		.from(courseEnrollment)
		.innerJoin(course, eq(courseEnrollment.courseId, course.id))
		.innerJoin(courseLecture, eq(courseLecture.enrollmentId, courseEnrollment.id))
		.where(eq(courseEnrollment.studentId, userId));

	return rows.map((r) => ({
		id: r.lectureId,
		enrollmentId: r.enrollmentId,
		courseId: r.courseId,
		code: r.code,
		title: r.title,
		lecturerName: r.lecturerName,
		hall: r.hall,
		dayOfWeek: r.dayOfWeek,
		startTime: r.startTime,
		endTime: r.endTime
	}));
}

export async function checkUserConflicts(
	userId: string,
	proposed: Array<LectureInput & { code: string; title: string }>,
	opts?: { ignoreCourseId?: string }
): Promise<LectureConflict[]> {
	const existing = await listStudentTimetable(userId);
	return findConflicts(proposed, existing, opts);
}

/**
 * Ensure a local Course row exists for a Sabify course; returns course id.
 * Does NOT invent an institution — caller must pass a real institutionId.
 * If institutionId is null, throws (do not write).
 */
export async function ensureLocalCourseFromSabify(opts: {
	sabifyCourseId: string;
	code: string;
	title: string;
	institutionId: string;
	department?: string | null;
	level?: string | number | null;
	fallbackLecturerId?: string | null;
	creditUnits?: number | null;
	semesterType?: number | null;
	semester?: string | null;
	sessionId?: string | null;
	sessionName?: string | null;
}): Promise<string> {
	const db = await getDbClient();

	const dept = opts.department?.trim() || 'Unknown';
	const lvl = opts.level != null ? String(opts.level) : '';

	const meta = {
		courseTitle: opts.title,
		sabifyCourseId: opts.sabifyCourseId,
		institutionId: opts.institutionId,
		department: dept,
		level: lvl,
		creditUnits: opts.creditUnits ?? null,
		semesterType: opts.semesterType ?? null,
		semester: opts.semester ?? null,
		sessionId: opts.sessionId ?? null,
		sessionName: opts.sessionName ?? null,
		...(opts.fallbackLecturerId ? { lecturerId: opts.fallbackLecturerId } : {})
	};

	const [existing] = await db
		.select({ id: course.id })
		.from(course)
		.where(
			or(
				eq(course.sabifyCourseId, opts.sabifyCourseId),
				and(eq(course.institutionId, opts.institutionId), eq(course.courseCode, opts.code))
			)
		)
		.limit(1);

	if (existing) {
		await db.update(course).set(meta).where(eq(course.id, existing.id));
		return existing.id;
	}

	const [created] = await db
		.insert(course)
		.values({
			courseCode: opts.code,
			...meta
		})
		.returning({ id: course.id });

	return created.id;
}
