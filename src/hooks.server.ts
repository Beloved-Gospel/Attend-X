// src/hooks.server.ts
// AttendX hooks: security headers, then authentication and session management.
// Public paths pass through; anything else without a valid session redirects to /signin.
// Sessions are validated from the cookie and refreshed or cleared on every request.
// CSP is set by kit.csp in svelte.config.js; baseline headers are added here.

import type { Handle } from '@sveltejs/kit';
import { redirect } from '@sveltejs/kit';
import { sequence } from '@sveltejs/kit/hooks';
import {
	getSessionTokenCookie,
	validateSessionToken,
	setSessionTokenCookie,
	deleteSessionTokenCookie
} from '$lib/server/session';

const publicExactPaths = ['/'];
const publicPrefixes = ['/signin', '/api/auth'];

const isPublic = (pathname: string) =>
	publicExactPaths.includes(pathname) ||
	publicPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(prefix + '/'));

const securityHeadersHandle: Handle = async ({ event, resolve }) => {
	const response = await resolve(event);

	const apply = (h: Headers) => {
		h.set('X-Content-Type-Options', 'nosniff');
		h.set('X-Frame-Options', 'DENY');
		h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
		// microphone is off: change to (self) if AttendX records or listens to audio.
		h.set('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(self)');
	};

	try {
		apply(response.headers);
		return response;
	} catch {
		// Some responses (for example proxied fetches) have immutable headers: copy and retry.
		const copy = new Response(response.body, response);
		apply(copy.headers);
		return copy;
	}
};

const handleAuth: Handle = async ({ event, resolve }) => {
	const isPublicPath = isPublic(event.url.pathname);
	const token = getSessionTokenCookie(event);

	if (!token) {
		event.locals.user = null;
		event.locals.session = null;
		event.locals.role = null;

		if (!isPublicPath) {
			redirect(303, '/signin');
		}

		return resolve(event);
	}

	const { session, user } = await validateSessionToken(token);

	if (session) {
		setSessionTokenCookie(event, token, session.expiresAt);
	} else {
		deleteSessionTokenCookie(event);
	}

	event.locals.user = user;
	event.locals.session = session;
	event.locals.role = user?.role ?? null;

	if (!user && !isPublicPath) {
		redirect(303, '/signin');
	}

	return resolve(event);
};

export const handle: Handle = sequence(securityHeadersHandle, handleAuth);