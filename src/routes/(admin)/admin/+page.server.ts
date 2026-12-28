// src/routes/(admin)/admin/+page.server.ts  ->  /admin  (institution admin home)
import { redirect } from '@sveltejs/kit';
import { and, count, eq } from 'drizzle-orm';
import { getDbClient } from '$lib/server/db';
import { institution, user, course } from '$lib/server/db/schema';
import { homePathForRole, isInstitutionAdminRole } from '$lib/roles';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const me = locals.user;
	if (!me) throw redirect(303, '/signin');
	// Platform admins have their own home at /owner; everyone else goes to theirs.
	if (!isInstitutionAdminRole(me.role) || !me.institutionId) {
		throw redirect(303, homePathForRole(me.role));
	}

	const db = await getDbClient();
	const [[inst], [lecturers], [students], [courses]] = await Promise.all([
		db.select({ name: institution.name }).from(institution).where(eq(institution.id, me.institutionId)).limit(1).then((r) => [r[0]]),
		db.select({ n: count() }).from(user).where(and(eq(user.institutionId, me.institutionId), eq(user.role, 'lecturer'))),
		db.select({ n: count() }).from(user).where(and(eq(user.institutionId, me.institutionId), eq(user.role, 'student'))),
		db.select({ n: count() }).from(course).where(eq(course.institutionId, me.institutionId))
	]);

	return {
		me: { name: me.name ?? me.email },
		institutionName: inst?.name ?? 'Your institution',
		stats: { lecturers: lecturers.n, students: students.n, courses: courses.n }
	};
};