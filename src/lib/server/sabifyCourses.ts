// src/lib/server/sabifyCourses.ts
// Bearer sabifyApiToken → Sabify /api/v1/me/*
// On 401/403: silent refresh via OAuth refresh_token, then retry once.

import { env } from '$env/dynamic/private';
import { refreshSabifyApiToken } from '$lib/server/sabifyAuth';

const SABIFY_BASE_URL = env.SABIFY_BASE_URL;

export class SabifyAuthError extends Error {
	constructor(message = 'Sabify authentication failed') {
		super(message);
		this.name = 'SabifyAuthError';
	}
}

export type SabifyCourse = {
	id: string;
	code: string;
	title: string;
	creditUnits: number | null;
	level: number | null;
	academicYear: string | null;
	department: string | null;
	semester: string | null;
	semesterType: number | null;
	sessionId: string | null;
	sessionName: string | null;
	sessionType: string | null;
	sessionIsActive: boolean;
	registrationStatus: string | null;
	registrationId: string | null;
};

export type SabifyTimetableSlot = {
	id: string;
	courseId: string;
	code: string | null;
	title: string | null;
	dayOfWeek: number;
	startTime: string;
	endTime: string;
	venue: string | null;
	lecturerName: string | null;
	type: string | null;
	scope: string | null;
	sessionId: string | null;
};

export type SabifySessionOption = {
	id: string;
	name: string;
	type: string | null;
	isActive: boolean;
	semesterTypes: number[];
};

const WEEKDAY_TO_JS: Record<string, number> = {
	SUN: 0,
	MON: 1,
	TUE: 2,
	WED: 3,
	THU: 4,
	FRI: 5,
	SAT: 6
};

function minutesToHHMM(mins: number): string {
	const h = Math.floor(mins / 60);
	const m = mins % 60;
	return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function asArray(
	payload: unknown,
	keys: string[] = ['data', 'items', 'results', 'registrations', 'courses', 'entries']
): unknown[] {
	if (Array.isArray(payload)) return payload;
	if (payload && typeof payload === 'object') {
		const o = payload as Record<string, unknown>;
		for (const k of keys) {
			if (Array.isArray(o[k])) return o[k] as unknown[];
		}
	}
	return [];
}

function normalizeRegistration(row: Record<string, unknown>): SabifyCourse | null {
	const course =
		row.course && typeof row.course === 'object'
			? (row.course as Record<string, unknown>)
			: row;
	const session =
		row.session && typeof row.session === 'object'
			? (row.session as Record<string, unknown>)
			: null;

	const id = String(course.id ?? row.courseId ?? '');
	const code = String(course.code ?? '')
		.trim()
		.toUpperCase();
	const title = String(course.title ?? course.name ?? '').trim();
	if (!id || !code || !title) return null;

	const semesterType =
		typeof course.semesterType === 'number'
			? course.semesterType
			: course.semester &&
				  typeof course.semester === 'object' &&
				  typeof (course.semester as { semesterType?: number }).semesterType === 'number'
				? (course.semester as { semesterType: number }).semesterType
				: typeof course.semester === 'string' && /2|second/i.test(course.semester)
					? 2
					: typeof course.semester === 'string' && /1|first/i.test(course.semester)
						? 1
						: null;

	const semesterLabel =
		typeof course.semester === 'string'
			? course.semester
			: semesterType
				? `Semester ${semesterType}`
				: null;

	return {
		id,
		code,
		title,
		creditUnits: typeof course.creditUnits === 'number' ? course.creditUnits : null,
		level: typeof course.level === 'number' ? course.level : null,
		academicYear:
			typeof course.academicYear === 'string'
				? course.academicYear
				: typeof session?.name === 'string'
					? session.name
					: null,
		department:
			typeof course.department === 'string'
				? course.department
				: course.department &&
					  typeof course.department === 'object' &&
					  'name' in (course.department as object)
					? String((course.department as { name: string }).name)
					: null,
		semester: semesterLabel,
		semesterType,
		sessionId: session
			? String(session.id ?? row.sessionId ?? '') || null
			: typeof row.sessionId === 'string'
				? row.sessionId
				: null,
		sessionName: session && typeof session.name === 'string' ? session.name : null,
		sessionType: session && typeof session.type === 'string' ? session.type : null,
		sessionIsActive: session ? Boolean(session.isActive) : false,
		registrationStatus: typeof row.status === 'string' ? row.status : 'ENROLLED',
		registrationId: typeof row.id === 'string' ? row.id : null
	};
}

function normalizeTimetableRow(raw: Record<string, unknown>): SabifyTimetableSlot | null {
	const id = String(raw.id ?? '');
	const courseId = String(raw.courseId ?? '');
	if (!id || !courseId) return null;

	const dayRaw = String(raw.day ?? '').toUpperCase();
	const dayOfWeek = WEEKDAY_TO_JS[dayRaw];
	if (dayOfWeek === undefined) return null;

	const startMinutes = Number(raw.startMinutes);
	const endMinutes = Number(raw.endMinutes);
	if (!Number.isFinite(startMinutes) || !Number.isFinite(endMinutes)) return null;

	const course =
		raw.course && typeof raw.course === 'object'
			? (raw.course as Record<string, unknown>)
			: null;

	return {
		id,
		courseId,
		code: course ? String(course.code ?? '') || null : null,
		title: course ? String(course.title ?? '') || null : null,
		dayOfWeek,
		startTime: minutesToHHMM(startMinutes),
		endTime: minutesToHHMM(endMinutes),
		venue: typeof raw.venue === 'string' ? raw.venue : null,
		lecturerName: typeof raw.lecturerName === 'string' ? raw.lecturerName : null,
		type: typeof raw.type === 'string' ? raw.type : null,
		scope: typeof raw.scope === 'string' ? raw.scope : null,
		sessionId: typeof raw.sessionId === 'string' ? raw.sessionId : null
	};
}

async function sabifyGetRaw(
	path: string,
	token: string
): Promise<{ data: unknown | null; status: number }> {
	if (!SABIFY_BASE_URL || !token) {
		return { data: null, status: 0 };
	}

	try {
		const res = await fetch(new URL(path, SABIFY_BASE_URL), {
			headers: {
				Authorization: `Bearer ${token}`,
				Accept: 'application/json'
			},
			signal: AbortSignal.timeout(12000)
		});

		if (res.status === 401 || res.status === 403) {
			throw new SabifyAuthError(`Sabify returned ${res.status}`);
		}

		if (!res.ok) {
			return { data: null, status: res.status };
		}

		const data = await res.json();
		return { data, status: res.status };
	} catch (err) {
		if (err instanceof SabifyAuthError) throw err;
		return { data: null, status: 0 };
	}
}

/**
 * GET with automatic silent refresh.
 * On 401/403 → refresh via OAuth refresh_token → retry once.
 * If refresh fails → re-throw SabifyAuthError.
 */
async function sabifyGet(
	path: string,
	token: string,
	userId?: string
): Promise<{ data: unknown | null; status: number; token: string }> {
	try {
		const result = await sabifyGetRaw(path, token);
		return { ...result, token };
	} catch (err) {
		if (!(err instanceof SabifyAuthError) || !userId) throw err;

		const newToken = await refreshSabifyApiToken(userId);
		if (!newToken) throw err;

		const result = await sabifyGetRaw(path, newToken);
		return { ...result, token: newToken };
	}
}

export async function fetchSabifyRegistrations(
	token: string,
	userId?: string
): Promise<SabifyCourse[]> {
	const { data: payload } = await sabifyGet('/api/v1/me/registrations', token, userId);

	if (!payload) {
		const { data: coursesPayload } = await sabifyGet('/api/v1/me/courses', token, userId);
		if (!coursesPayload) return [];
		const rows = asArray(coursesPayload, ['courses', 'data', 'items']);
		return rows
			.map((r) =>
				r && typeof r === 'object'
					? normalizeRegistration({
							course: r as Record<string, unknown>,
							status: 'ENROLLED'
						})
					: null
			)
			.filter((c): c is SabifyCourse => c !== null);
	}

	const rows = asArray(payload, ['registrations', 'data', 'items', 'results']);
	const out: SabifyCourse[] = [];
	const seen = new Set<string>();

	for (const row of rows) {
		if (!row || typeof row !== 'object') continue;
		const r = row as Record<string, unknown>;
		const statusStr = String(r.status ?? 'ENROLLED').toUpperCase();
		if (statusStr === 'DROPPED' || statusStr === 'FAILED') continue;
		const c = normalizeRegistration(r);
		if (!c || seen.has(c.id)) continue;
		seen.add(c.id);
		out.push(c);
	}
	return out;
}

export async function fetchSabifyTimetable(
	token: string,
	userId?: string
): Promise<SabifyTimetableSlot[]> {
	const { data: payload } = await sabifyGet('/api/v1/me/timetable', token, userId);
	if (!payload) return [];
	const rows = asArray(payload, ['entries', 'timetable', 'data', 'items', 'results']);
	const out: SabifyTimetableSlot[] = [];
	for (const row of rows) {
		if (!row || typeof row !== 'object') continue;
		const slot = normalizeTimetableRow(row as Record<string, unknown>);
		if (slot) out.push(slot);
	}
	return out;
}

export function buildSessionOptions(courses: SabifyCourse[]): SabifySessionOption[] {
	const map = new Map<string, SabifySessionOption>();
	for (const c of courses) {
		const id = c.sessionId ?? 'unknown';
		const existing = map.get(id);
		if (!existing) {
			map.set(id, {
				id,
				name: c.sessionName ?? c.academicYear ?? 'Current session',
				type: c.sessionType,
				isActive: c.sessionIsActive,
				semesterTypes: c.semesterType ? [c.semesterType] : []
			});
		} else if (c.semesterType && !existing.semesterTypes.includes(c.semesterType)) {
			existing.semesterTypes.push(c.semesterType);
		}
	}
	return [...map.values()].sort((a, b) => Number(b.isActive) - Number(a.isActive));
}

export async function fetchSabifyCatalog(token: string, userId?: string) {
	const [courses, slots] = await Promise.all([
		fetchSabifyRegistrations(token, userId),
		fetchSabifyTimetable(token, userId)
	]);
	const timetableByCourseId: Record<string, SabifyTimetableSlot[]> = {};
	for (const s of slots) {
		(timetableByCourseId[s.courseId] ??= []).push(s);
	}
	return {
		courses,
		timetableByCourseId,
		sessions: buildSessionOptions(courses)
	};
}