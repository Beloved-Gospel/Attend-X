// src/lib/server/studentCourses.ts
//
// The one place that decides which of a student's registered courses are shown.
// The AttendX database (course + course_enrollment) is always queried FIRST and is
// the source of truth; Sabify may only fill in session / semester details that
// the DB row is missing. Students refresh their courses from /courses-reg, which
// writes those details into the DB.
//
// A course is shown when the student REGISTERED it in their CURRENT SESSION (the
// newest session among their registered courses). Level and department are NOT
// applied by default: registration is the authority, and filtering on them hides
// legitimate courses (carry-overs from a lower level, GST/general courses and
// electives from other departments). Pass `level: true` / `department: true` to
// opt in. A value that is unknown on either side never hides a course.

import { eq } from 'drizzle-orm';
import { course, courseEnrollment, user } from '$lib/server/db/schema';
import type { getDbClient } from '$lib/server/db';

type Db = Awaited<ReturnType<typeof getDbClient>>;

export interface RegisteredCourse {
	id: string;
	code: string;
	title: string;
	department: string;
	level: string;
	sabifyCourseId: string | null;
	creditUnits: number | null;
	semester: string | null;
	semesterType: number | null;
	sessionId: string | null;
	sessionName: string | null;
	enrolledAt: Date;
}

/** Details Sabify can supply for a course whose DB row lacks them. */
export interface SabifyCourseMeta {
	sessionId: string | null;
	sessionName: string | null;
	semesterType: number | null;
	semester: string | null;
	creditUnits: number | null;
}

export interface SessionOption {
	id: string;
	name: string;
	isActive: boolean; // true = the student's current session
}

export interface CourseFilters {
	/** undefined = current session, 'all' = every registered session, else a session id. */
	session?: string;
	/** 1 | 2 limits to that semester; null/undefined = both. */
	semesterType?: 1 | 2 | null;
	/** Set true to also require a level / department match (off by default). */
	level?: boolean;
	department?: boolean;
	orderBy?: 'code' | 'recent';
}

export interface StudentCourses {
	/** Courses after the session / level / department scope is applied. */
	courses: RegisteredCourse[];
	/** Every course the student has registered, before any filtering. */
	totalCount: number;
	/** Sessions the student actually has registered courses in, newest first. */
	sessions: SessionOption[];
	/** The session the list is showing, or 'all'. */
	selectedSessionId: string;
	scope: {
		session: { id: string; name: string } | null;
		level: string | null;
		department: string | null;
	};
}

// ── Normalisation ────────────────────────────────────────────────────────────

/** "300", 300 and "300 Level" all become "300". */
function normaliseLevel(v: string | number | null | undefined): string {
	return String(v ?? '').match(/\d+/)?.[0] ?? '';
}

/** Case, spacing and a leading "Department of" don't matter. */
function normaliseDepartment(v: string | null | undefined): string {
	return String(v ?? '')
		.toLowerCase()
		.replace(/^(department|dept\.?)\s+of\s+/, '')
		.replace(/\s+/g, ' ')
		.trim();
}

// ── 1. Database first ────────────────────────────────────────────────────────

export async function listRegisteredCourses(db: Db, studentId: string): Promise<RegisteredCourse[]> {
	return db
		.select({
			id: course.id,
			code: course.courseCode,
			title: course.courseTitle,
			department: course.department,
			level: course.level,
			sabifyCourseId: course.sabifyCourseId,
			creditUnits: course.creditUnits,
			semester: course.semester,
			semesterType: course.semesterType,
			sessionId: course.sessionId,
			sessionName: course.sessionName,
			enrolledAt: courseEnrollment.createdAt
		})
		.from(courseEnrollment)
		.innerJoin(course, eq(courseEnrollment.courseId, course.id))
		.where(eq(courseEnrollment.studentId, studentId));
}

// ── 2. Sabify only when the DB is missing details ────────────────────────────

/** True when some registered course has no session or semester stored in the DB. */
export function needsSabifyMetadata(rows: RegisteredCourse[]): boolean {
	return rows.some((r) => r.sabifyCourseId && (r.sessionId == null || r.semesterType == null));
}

/** Fills ONLY the fields that are empty in the DB; the DB value always wins. */
export function applySabifyMeta(
	rows: RegisteredCourse[],
	meta: Map<string, SabifyCourseMeta>
): RegisteredCourse[] {
	return rows.map((r) => {
		const m = r.sabifyCourseId ? meta.get(r.sabifyCourseId) : undefined;
		if (!m) return r;
		return {
			...r,
			sessionId: r.sessionId ?? m.sessionId,
			sessionName: r.sessionName ?? m.sessionName,
			semesterType: r.semesterType ?? m.semesterType,
			semester: r.semester ?? m.semester,
			creditUnits: r.creditUnits ?? m.creditUnits
		};
	});
}

// ── 3. Scope: current session + level + department ───────────────────────────

/** Distinct sessions among the registered courses, newest first (by name, e.g. 2025/2026). */
function sessionsOf(rows: RegisteredCourse[]): { id: string; name: string }[] {
	const map = new Map<string, string>();
	for (const r of rows) {
		if (r.sessionId && !map.has(r.sessionId)) map.set(r.sessionId, r.sessionName ?? r.sessionId);
	}
	return [...map.entries()]
		.map(([id, name]) => ({ id, name }))
		.sort((a, b) => b.name.localeCompare(a.name, undefined, { numeric: true }));
}

export function scopeCourses(
	all: RegisteredCourse[],
	student: { level?: string | number | null; department?: string | null },
	filters: CourseFilters = {}
): StudentCourses {
	const registeredSessions = sessionsOf(all);
	const current = registeredSessions[0] ?? null;
	const level = normaliseLevel(student.level) || null;
	const department = normaliseDepartment(student.department) || null;

	// Only sessions the student really registered in can be chosen.
	const selectedSessionId =
		filters.session === 'all'
			? 'all'
			: filters.session && registeredSessions.some((s) => s.id === filters.session)
				? filters.session
				: (current?.id ?? 'all');

	const courses = all.filter((c) => {
		if (selectedSessionId !== 'all' && c.sessionId && c.sessionId !== selectedSessionId) {
			return false;
		}
		if (
			filters.semesterType != null &&
			c.semesterType != null &&
			c.semesterType !== filters.semesterType
		) {
			return false;
		}
		if (filters.level === true && level) {
			const courseLevel = normaliseLevel(c.level);
			if (courseLevel && courseLevel !== level) return false;
		}
		if (filters.department === true && department) {
			const courseDepartment = normaliseDepartment(c.department);
			if (courseDepartment && courseDepartment !== department) return false;
		}
		return true;
	});

	courses.sort(
		filters.orderBy === 'recent'
			? (a, b) => b.enrolledAt.getTime() - a.enrolledAt.getTime()
			: (a, b) => a.code.localeCompare(b.code)
	);

	return {
		courses,
		totalCount: all.length,
		sessions: registeredSessions.map((s) => ({ ...s, isActive: s.id === current?.id })),
		selectedSessionId,
		scope: { session: current, level, department }
	};
}

/** DB query + scope in one call (no Sabify). Used by the dashboard. */
export async function getStudentCourses(
	db: Db,
	student: { id: string; level?: string | number | null; department?: string | null },
	filters: CourseFilters = {}
): Promise<StudentCourses> {
	return scopeCourses(await listRegisteredCourses(db, student.id), student, filters);
}

// ── Keep level / department fresh ────────────────────────────────────────────

/**
 * Copies the student's academic profile from Sabify into the user row when it
 * changed, so the level and department filters have something to match on.
 */
export async function syncAcademicProfile(
	db: Db,
	userId: string,
	stored: { level: string | null; department: string | null; college: string | null },
	fresh: {
		level?: string | number | null;
		department?: string | null;
		college?: string | null;
	} | null
): Promise<void> {
	if (!fresh) return;

	const level = fresh.level != null ? String(fresh.level).trim() : '';
	const department = fresh.department?.trim() ?? '';
	const college = fresh.college?.trim() ?? '';

	const changes: { level?: string; department?: string; college?: string } = {};
	if (level && level !== stored.level) changes.level = level;
	if (department && department !== stored.department) changes.department = department;
	if (college && college !== stored.college) changes.college = college;
	if (Object.keys(changes).length === 0) return;

	try {
		await db.update(user).set(changes).where(eq(user.id, userId));
	} catch (err) {
		console.error('[student-courses] academic profile sync failed:', err);
	}
}