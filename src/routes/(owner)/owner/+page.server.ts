// src/routes/(owner)/owner/+page.server.ts  ->  /owner  (shown in the UI as "Admin")
import { count } from 'drizzle-orm';
import { getDbClient } from '$lib/server/db';
import { institution, user, course } from '$lib/server/db/schema';
import { roleName } from '$lib/roles';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const db = await getDbClient();
	const [[inst], [users], [courses]] = await Promise.all([
		db.select({ n: count() }).from(institution),
		db.select({ n: count() }).from(user),
		db.select({ n: count() }).from(course)
	]);

	return {
		me: { name: locals.user!.name ?? locals.user!.email, roleName: roleName[locals.user!.role as keyof typeof roleName] },
		stats: { institutions: inst.n, users: users.n, courses: courses.n }
	};
};