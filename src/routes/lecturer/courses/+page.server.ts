// src/routes/lecturer/courses/+page.server.ts
import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getDbClient } from '$lib/server/db';
import { course, courseEnrollment } from '$lib/server/db/schema';
import { eq, and } from 'drizzle-orm';
import { bumpUsersApi } from '$lib/server/cache/api-cache';

export const load: PageServerLoad = async ({ locals }) => {
	// (lecturer)/+layout.server.ts already enforces auth + role, but keep
	// this narrow guard so the load fn is safe even if that ever changes.
	if (!locals.user) {
		throw redirect(303, '/signin');
	}

	const db = await getDbClient();

	try {
		const courses = await db
			.select({
				id: course.id,
				courseCode: course.courseCode,
				courseTitle: course.courseTitle,
				department: course.department,
				level: course.level,
				createdAt: course.createdAt
			})
			.from(course)
			.where(eq(course.lecturerId, locals.user.id))
			.orderBy(course.createdAt);

		return { courses };
	} catch (err) {
		console.error('Failed to load lecturer courses:', err);
		return { courses: [] };
	}
};

export const actions: Actions = {
	create: async ({ request, locals }) => {
		if (!locals.user) {
			return fail(401, { success: false, message: 'Unauthorized. Please sign in.' });
		}

		const institutionId = locals.user.institutionId;
		if (!institutionId) {
			return fail(400, {
				success: false,
				message: 'Your account is not linked to an institution.'
			});
		}

		const formData = await request.formData();
		const courseCode = formData.get('courseCode')?.toString().trim().toUpperCase();
		const courseTitle = formData.get('courseTitle')?.toString().trim();
		const department = formData.get('department')?.toString().trim();
		const level = formData.get('level')?.toString().trim();

		if (!courseCode || !courseTitle || !department || !level) {
			return fail(400, { success: false, message: 'All fields are required.' });
		}

		const db = await getDbClient();

		try {
			await db.insert(course).values({
				institutionId,
				lecturerId: locals.user.id,
				courseCode,
				courseTitle,
				department,
				level
			});

			return { success: true, message: `${courseCode} created successfully.` };
		} catch (err: any) {
			// Unique violation on (institutionId, courseCode) — institution_course_code_idx
			if (err?.code === '23505') {
				return fail(400, {
					success: false,
					message: `Course code "${courseCode}" already exists at your institution.`
				});
			}
			console.error('Course creation error:', err);
			return fail(500, { success: false, message: 'Failed to create course. Please try again.' });
		}
	},

	remove: async ({ request, locals }) => {
		if (!locals.user) {
			return fail(401, { success: false, message: 'Unauthorized. Please sign in.' });
		}

		const formData = await request.formData();
		const courseId = formData.get('courseId')?.toString();

		if (!courseId) {
			return fail(400, { success: false, message: 'Invalid course.' });
		}

		const db = await getDbClient();

		try {
			// Scoped to lecturerId so a lecturer can only delete their own
			// courses, never someone else's by guessing/forging an id.
			// Enrollments are removed with the course (ON DELETE CASCADE), so remember who was
			// enrolled: their cached course list and timetable must be dropped too.
			const enrolled = await db
				.select({ studentId: courseEnrollment.studentId })
				.from(courseEnrollment)
				.innerJoin(course, eq(courseEnrollment.courseId, course.id))
				.where(and(eq(course.id, courseId), eq(course.lecturerId, locals.user.id)));

			const deleted = await db
				.delete(course)
				.where(and(eq(course.id, courseId), eq(course.lecturerId, locals.user.id)))
				.returning({ id: course.id });

			if (deleted.length > 0) {
				await bumpUsersApi(
					enrolled.map((e) => e.studentId),
					'academics',
					'timetable'
				);
			}

			return { success: true, message: 'Course removed.' };
		} catch (err) {
			console.error('Course deletion error:', err);
			return fail(500, { success: false, message: 'Failed to delete course. Please try again.' });
		}
	}
};