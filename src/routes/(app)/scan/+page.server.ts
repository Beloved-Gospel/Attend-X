// src/routes/(app)/scan/+page.server.ts
import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { verifySessionCode } from '$lib/server/attendance';

export const load: PageServerLoad = async ({ locals }) => {
	// Adjust to however you expose the authenticated user in locals.
	if (!locals.user) {
		throw redirect(303, '/signin');
	}
	return {};
};

export const actions: Actions = {
	checkin: async ({ request, cookies, locals }) => {
		if (!locals.user) {
			return fail(401, { success: false, message: 'You must be signed in to check in.' });
		}

		const formData = await request.formData();
		const rawCode = formData.get('code')?.toString();

		if (!rawCode) {
			return fail(400, { success: false, message: 'Please enter a session code.' });
		}

		try {
			const session = await verifySessionCode(rawCode);

			if (!session) {
				return fail(400, { success: false, message: 'Invalid or expired session code.' });
			}

			// Stash the verified session ID server-side so the Face ID step
			// trusts this cookie rather than any value the client could tamper with.
			cookies.set('checkin_session', session.id, {
				path: '/', // '/' so /api/face/return receives it too
				httpOnly: true,
				secure: true,
				sameSite: 'lax',
				maxAge: 60 * 10 // 10 minutes to complete Face ID
			});
		} catch (err) {
			console.error('Check-in code verification error:', err);
			return fail(500, { success: false, message: 'Something went wrong. Please try again.' });
		}

		throw redirect(303, '/scan/verify-face');
	}
};