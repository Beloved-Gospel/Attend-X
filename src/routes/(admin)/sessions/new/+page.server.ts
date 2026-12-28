// src/routes/(admin)/sessions/new/+page.server.ts
import { fail, redirect, isRedirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getDbClient } from '$lib/server/db';
import { course, attendanceSession } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateSessionCode(length = 6): string {
	const bytes = new Uint8Array(length);
	crypto.getRandomValues(bytes);
	return Array.from(bytes, (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
}

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) {
		throw redirect(303, '/signin');
	}

	const db = await getDbClient();
 
	try {
		const courses = await db
			.select()
			.from(course)
			.where(eq(course.institutionId, locals.user.institutionId!));

		return { courses };
	} catch (err) {
		console.error('Failed to load courses for session creation:', err);
		return { courses: [] };
	}
};

export const actions: Actions = {
	create: async ({ request, locals }) => {
		if (!locals.user) {
			return fail(401, { success: false, message: 'Unauthorized' });
		}

		const formData = await request.formData();
		const courseId = formData.get('courseId')?.toString();
		const latitude = parseFloat(formData.get('latitude')?.toString() || '0');
		const longitude = parseFloat(formData.get('longitude')?.toString() || '0');
		const radiusMeters = parseInt(formData.get('radiusMeters')?.toString() || '50', 10);
		const durationMinutes = parseInt(formData.get('durationMinutes')?.toString() || '30', 10);

		if (!courseId || isNaN(latitude) || isNaN(longitude)) {
			return fail(400, {
				success: false,
				message: 'Please provide valid course and location parameters.'
			});
		}

		const db = await getDbClient();

		try {
			const [selectedCourse] = await db
				.select()
				.from(course)
				.where(eq(course.id, courseId))
				.limit(1);

			if (!selectedCourse) {
				return fail(400, { success: false, message: 'Selected course not found.' });
			}

			const closesAt = new Date(Date.now() + durationMinutes * 60 * 1000);

			await db.insert(attendanceSession).values({
				institutionId: locals.user.institutionId!,
				lecturerId: locals.user.id,
				courseCode: selectedCourse.courseCode,
				courseTitle: selectedCourse.courseTitle,
				code: generateSessionCode(),
				latitude,
				longitude,
				radiusMeters,
				isOpen: true,
				closesAt
			});
		} catch (err) {
			if (isRedirect(err)) throw err;
			console.error('Failed to create attendance session:', err);
			return fail(500, { success: false, message: 'Server error while starting session.' });
		}

		throw redirect(303, '/sessions/active');
	}
};