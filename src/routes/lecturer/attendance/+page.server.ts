// src/routes/lecturer/attendance/+page.server.ts
import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getDbClient } from '$lib/server/db';
import { attendanceSession, attendanceRecord } from '$lib/server/db/schema';
import { eq, and, desc, inArray, sql } from 'drizzle-orm';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) {
		throw redirect(303, '/signin');
	}

	const db = await getDbClient();

	try {
		const sessions = await db
			.select()
			.from(attendanceSession)
			.where(eq(attendanceSession.lecturerId, locals.user.id))
			.orderBy(desc(attendanceSession.createdAt));

		if (sessions.length === 0) {
			return { sessions: [] };
		}

		const sessionIds = sessions.map((s) => s.id);

		const counts = await db
			.select({
				sessionId: attendanceRecord.attendanceSessionId,
				count: sql<number>`count(*)::int`
			})
			.from(attendanceRecord)
			.where(inArray(attendanceRecord.attendanceSessionId, sessionIds))
			.groupBy(attendanceRecord.attendanceSessionId);

		const countMap = new Map(counts.map((c) => [c.sessionId, c.count]));

		return {
			sessions: sessions.map((s) => ({
				...s,
				checkedInCount: countMap.get(s.id) ?? 0
			}))
		};
	} catch (err) {
		console.error('Failed to load lecturer attendance sessions:', err);
		return { sessions: [] };
	}
};

export const actions: Actions = {
	close: async ({ request, locals }) => {
		if (!locals.user) {
			return fail(401, { success: false, message: 'Unauthorized. Please sign in.' });
		}

		const formData = await request.formData();
		const sessionId = formData.get('sessionId')?.toString();

		if (!sessionId) {
			return fail(400, { success: false, message: 'Invalid session.' });
		}

		const db = await getDbClient();

		try {
			await db
				.update(attendanceSession)
				.set({ isOpen: false })
				.where(and(eq(attendanceSession.id, sessionId), eq(attendanceSession.lecturerId, locals.user.id)));

			return { success: true, message: 'Session closed.' };
		} catch (err) {
			console.error('Close session error:', err);
			return fail(500, { success: false, message: 'Failed to close session. Please try again.' });
		}
	}
};