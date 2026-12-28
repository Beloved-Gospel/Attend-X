// src/routes/(admin)/+layout.server.ts

import { redirect } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { publicLocalsUser } from '$lib/server/publicUser';

export const load: LayoutServerLoad = async ({ locals }) => {
	if (!locals.user) {
		throw redirect(303, '/signin');
	}

	const allowedRoles = ['institution_admin', 'super_admin', 'lecturer', 'owner'];
	if (!allowedRoles.includes(locals.user.role)) {
		throw redirect(303, '/dashboard');
	}

	return {
		user: publicLocalsUser(locals.user as Record<string, unknown>)
	};
};