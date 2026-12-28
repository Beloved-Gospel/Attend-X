// src/routes/(admin)/users/+page.server.ts
import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getDbClient } from '$lib/server/db';
import { user } from '$lib/server/db/schema';
import { eq, and, ne, notInArray } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import { hashPassword } from '$lib/server/password';

// Only these roles may manage users. Layout guards do NOT protect form
// actions, so every action below re-checks this itself.
const MANAGER_ROLES: string[] = ['institution_admin', 'super_admin', 'owner'];

// Roles that can never be changed from this page.
const PROTECTED_ROLES: string[] = ['institution_admin', 'super_admin', 'owner'];

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) {
		throw redirect(303, '/signin');
	}
	if (!MANAGER_ROLES.includes(locals.user.role)) {
		throw redirect(303, '/dashboard');
	}

	const institutionId = locals.user.institutionId;
	if (!institutionId) {
		return { users: [] };
	}

	const db = await getDbClient();

	try {
		const users = await db
			.select({
				id: user.id,
				name: user.name,
				surname: user.surname,
				firstname: user.firstname,
				email: user.email,
				role: user.role,
				matricNumber: user.matricNumber,
				department: user.department,
				emailVerified: user.emailVerified,
				createdAt: user.createdAt
			})
			.from(user)
			.where(and(eq(user.institutionId, institutionId), ne(user.id, locals.user.id)))
			.orderBy(user.role, user.surname);

		return { users };
	} catch (err) {
		console.error('Failed to load institution users:', err);
		return { users: [] };
	}
};

export const actions: Actions = {
	createUser: async ({ request, locals }) => {
		if (!locals.user) {
			return fail(401, { success: false, message: 'Unauthorized. Please sign in.' });
		}
		if (!MANAGER_ROLES.includes(locals.user.role)) {
			return fail(403, { success: false, message: 'You do not have permission to do this.' });
		}

		const institutionId = locals.user.institutionId;
		if (!institutionId) {
			return fail(400, { success: false, message: 'Your account is not linked to an institution.' });
		}

		const formData = await request.formData();
		const role = formData.get('role')?.toString();
		const surname = formData.get('surname')?.toString().trim();
		const firstname = formData.get('firstname')?.toString().trim();
		const email = formData.get('email')?.toString().trim().toLowerCase();
		const matricNumber = formData.get('matricNumber')?.toString().trim() || null;
		const department = formData.get('department')?.toString().trim() || null;

		if (role !== 'lecturer' && role !== 'student') {
			return fail(400, { success: false, message: 'Role must be lecturer or student.' });
		}
		if (!surname || !firstname || !email) {
			return fail(400, { success: false, message: 'Surname, first name, and email are required.' });
		}

		const db = await getDbClient();

		try {
			// Everyone signs in with Sabify. The password hash column still needs a
			// value, so store a random one that nobody knows (it can never be used).
			const passwordHash = await hashPassword(randomBytes(32).toString('hex'));

			await db.insert(user).values({
				institutionId,
				role,
				surname,
				firstname,
				name: `${firstname} ${surname}`.trim(),
				email,
				matricNumber,
				department,
				passwordHash,
				emailVerified: false
			});

			// On their first Sabify login, SSO matches this account by matric number
			// or email, links it and keeps the role set here.
			return {
				success: true,
				message: `${firstname} ${surname} added. They can now sign in with Sabify using ${email}.`
			};
		} catch (err: any) {
			if (err?.code === '23505') {
				return fail(400, { success: false, message: 'A user with that email already exists.' });
			}
			console.error('Create user error:', err);
			return fail(500, { success: false, message: 'Failed to create user. Please try again.' });
		}
	},

	updateRole: async ({ request, locals }) => {
		if (!locals.user) {
			return fail(401, { success: false, message: 'Unauthorized. Please sign in.' });
		}
		if (!MANAGER_ROLES.includes(locals.user.role)) {
			return fail(403, { success: false, message: 'You do not have permission to do this.' });
		}

		const institutionId = locals.user.institutionId;
		if (!institutionId) {
			return fail(400, { success: false, message: 'Your account is not linked to an institution.' });
		}

		const formData = await request.formData();
		const userId = formData.get('userId')?.toString();
		const role = formData.get('role')?.toString();

		if (!userId || (role !== 'lecturer' && role !== 'student')) {
			return fail(400, { success: false, message: 'Invalid request.' });
		}

		const db = await getDbClient();

		try {
			// Scoped to the admin's own institution, and admin/owner accounts are
			// excluded so they can't be demoted from here.
			const updated = await db
				.update(user)
				.set({ role })
				.where(
					and(
						eq(user.id, userId),
						eq(user.institutionId, institutionId),
						notInArray(user.role, PROTECTED_ROLES)
					)
				)
				.returning({ id: user.id });

			if (updated.length === 0) {
				return fail(404, { success: false, message: 'User not found or cannot be changed.' });
			}

			return { success: true, message: 'Role updated.' };
		} catch (err) {
			console.error('Update role error:', err);
			return fail(500, { success: false, message: 'Failed to update role. Please try again.' });
		}
	}
};