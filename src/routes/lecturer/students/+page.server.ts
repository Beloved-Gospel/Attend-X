// src/routes/lecturer/students/+page.server.ts
import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getDbClient } from '$lib/server/db';
import { course, courseEnrollment, user } from '$lib/server/db/schema';
import { eq, and, inArray } from 'drizzle-orm';
import { bumpUserApi } from '$lib/server/cache/api-cache';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) {
		throw redirect(303, '/signin');
	}

	const db = await getDbClient();

	try {
		const lecturerCourses = await db
			.select({
				id: course.id,
				courseCode: course.courseCode,
				courseTitle: course.courseTitle
			})
			.from(course)
			.where(eq(course.lecturerId, locals.user.id));

		if (lecturerCourses.length === 0) {
			return { courses: [] };
		}

		const courseIds = lecturerCourses.map((c) => c.id);

		const enrollments = await db
			.select({
				enrollmentId: courseEnrollment.id,
				courseId: courseEnrollment.courseId,
				studentId: user.id,
				name: user.name,
				surname: user.surname,
				firstname: user.firstname,
				matricNumber: user.matricNumber,
				email: user.email,
				enrolledAt: courseEnrollment.createdAt
			})
			.from(courseEnrollment)
			.innerJoin(user, eq(courseEnrollment.studentId, user.id))
			.where(inArray(courseEnrollment.courseId, courseIds));

		const courses = lecturerCourses.map((c) => ({
			...c,
			students: enrollments.filter((e) => e.courseId === c.id)
		}));

		return { courses };
	} catch (err) {
		console.error('Failed to load lecturer students:', err);
		return { courses: [] };
	}
};

export const actions: Actions = {
	unenroll: async ({ request, locals }) => {
		if (!locals.user) {
			return fail(401, { success: false, message: 'Unauthorized. Please sign in.' });
		}

		const formData = await request.formData();
		const enrollmentId = formData.get('enrollmentId')?.toString();
		const courseId = formData.get('courseId')?.toString();

		if (!enrollmentId || !courseId) {
			return fail(400, { success: false, message: 'Invalid request.' });
		}

		const db = await getDbClient();

		try {
			// Confirm this course actually belongs to the lecturer before
			// touching any enrollment row — prevents unenrolling a student
			// from a course a lecturer doesn't own via a forged form post.
			const [owned] = await db
				.select({ id: course.id })
				.from(course)
				.where(and(eq(course.id, courseId), eq(course.lecturerId, locals.user.id)))
				.limit(1);

			if (!owned) {
				return fail(403, { success: false, message: 'You do not manage this course.' });
			}

			const removed = await db
				.delete(courseEnrollment)
				.where(and(eq(courseEnrollment.id, enrollmentId), eq(courseEnrollment.courseId, courseId)))
				.returning({ studentId: courseEnrollment.studentId });

			// The student's cached course list and timetable no longer match the database.
			for (const r of removed) await bumpUserApi(r.studentId, 'academics', 'timetable');

			return { success: true, message: 'Student removed from course.' };
		} catch (err) {
			console.error('Unenroll error:', err);
			return fail(500, { success: false, message: 'Failed to remove student. Please try again.' });
		}
	}
};