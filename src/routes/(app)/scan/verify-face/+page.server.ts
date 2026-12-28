// src/routes/(app)/scan/verify-face/+page.server.ts
//
// Face verification now happens on Sabify. This page only starts it (via
// POST /api/face/sabify/start) and shows the outcome when Sabify sends the
// student back through /api/face/return with ?face=<result>.

import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ cookies, locals, url }) => {
	if (!locals.user) throw redirect(303, '/signin');

	const face = url.searchParams.get('face');
	const hasSession = Boolean(cookies.get('checkin_session'));

	// A finished check-in has no session cookie left, but still shows its result.
	if (!face && !hasSession) throw redirect(303, '/scan');

	return { face, hasSession };
};