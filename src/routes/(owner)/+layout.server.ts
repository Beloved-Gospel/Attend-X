// src/routes/(owner)/+layout.server.ts
// Guards everything in the (owner) group: platform roles only (owner, super_admin).
import { redirect } from '@sveltejs/kit';
import { homePathForRole, isPlatformRole } from '$lib/roles';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals }) => {
	if (!locals.user) throw redirect(303, '/signin');
	if (!isPlatformRole(locals.user.role)) throw redirect(303, homePathForRole(locals.user.role));
	return {};
};