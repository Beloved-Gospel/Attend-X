// src/routes/(app)/+layout.server.ts

import type { LayoutServerLoad } from './$types';
import { requireAuth } from '$lib/server/guards';
import { publicLocalsUser } from '$lib/server/publicUser';

export const load: LayoutServerLoad = async (event) => {
	await requireAuth(event);

	return {
		user: publicLocalsUser(event.locals.user as Record<string, unknown>),
		role: event.locals.role
	};
};