// src/routes/lecturer/+layout.server.ts
import { redirect } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals }) => {
	if (!locals.user) {
		throw redirect(303, '/signin');
	}

	// Adjust here if institution_admin/owner should also manage courses —
	// for now this section is lecturer-only.
	if (locals.user.role !== 'lecturer') {
		throw redirect(303, '/dashboard');
	}

	return {};
};
