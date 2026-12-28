// src/routes/(auth)/signin/+page.server.ts
//
// Sabify is the only sign-in method. The sign-in itself happens at
// /api/auth/callback; this page only bounces already-signed-in users.

import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	if (locals.user) {
		throw redirect(303, '/dashboard');
	}
	return {};
};