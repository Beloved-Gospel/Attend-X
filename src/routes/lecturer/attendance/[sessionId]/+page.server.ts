// src/routes/lecturer/attendance/[sessionId]/+page.server.ts
import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getDbClient } from '$lib/server/db';
import { attendanceSession, attendanceRecord, user, attendanceStatusEnum } from '$lib/server/db/schema';
import { eq, and, desc } from 'drizzle-orm';
import { bumpUserApi } from '$lib/server/cache/api-cache';

const VALID_STATUSES = attendanceStatusEnum.enumValues; // ['present', 'late', 'absent']

export const load: PageServerLoad = async ({ params, locals }) => {
	if (!locals.user) {
		throw redirect(303, '/signin');
	}

	const db = await getDbClient();

	const [session] = await db
		.select()
		.from(attendanceSession)
		.where(
			and(eq(attendanceSession.id, params.sessionId), eq(attendanceSession.lecturerId, locals.user.id))
		)
		.limit(1);

	if (!session) {
		throw error(404, 'Session not found.');
	}

	const records = await db
		.select({
			id: attendanceRecord.id,
			studentId: user.id,
			name: user.name,
			surname: user.surname,
			firstname: user.firstname,
			matricNumber: user.matricNumber,
			status: attendanceRecord.status,
			checkedInAt: attendanceRecord.checkedInAt,
			distanceMeters: attendanceRecord.distanceMeters,
			faceVerified: attendanceRecord.faceVerified
		})
		.from(attendanceRecord)
		.innerJoin(user, eq(attendanceRecord.studentId, user.id))
		.where(eq(attendanceRecord.attendanceSessionId, session.id))
		.orderBy(desc(attendanceRecord.checkedInAt));

	return { session, records };
};

export const actions: Actions = {
	updateStatus: async ({ request, params, locals }) => {
		if (!locals.user) {
			return fail(401, { success: false, message: 'Unauthorized. Please sign in.' });
		}

		const formData = await request.formData();
		const recordId = formData.get('recordId')?.toString();
		const status = formData.get('status')?.toString();

		if (!recordId || !status || !VALID_STATUSES.includes(status as (typeof VALID_STATUSES)[number])) {
			return fail(400, { success: false, message: 'Invalid status.' });
		}

		const db = await getDbClient();

		try {
			// Confirm the session (and therefore this record) belongs to the
			// signed-in lecturer before allowing the update.
			const [session] = await db
				.select({ id: attendanceSession.id })
				.from(attendanceSession)
				.where(
					and(eq(attendanceSession.id, params.sessionId), eq(attendanceSession.lecturerId, locals.user.id))
				)
				.limit(1);

			if (!session) {
				return fail(403, { success: false, message: 'You do not manage this session.' });
			}

			const changed = await db
				.update(attendanceRecord)
				.set({ status: status as (typeof VALID_STATUSES)[number] })
				.where(and(eq(attendanceRecord.id, recordId), eq(attendanceRecord.attendanceSessionId, session.id)))
				.returning({ studentId: attendanceRecord.studentId });

			// The student's cached history and summary stats use this status.
			for (const c of changed) await bumpUserApi(c.studentId, 'attendance');

			return { success: true, message: 'Attendance updated.' };
		} catch (err) {
			console.error('Update attendance status error:', err);
			return fail(500, { success: false, message: 'Failed to update attendance. Please try again.' });
		}
	}
};