// src/routes/api/auth/callback/+server.ts
//
// The single endpoint for "Sign in with Sabify".
//
//   GET /api/auth/callback                       → START: create the PKCE
//        attempt, store it in a short-lived cookie, redirect to Sabify.
//        Every "Sign in with Sabify" link points here.
//   GET /api/auth/callback?code=...&state=...    → FINISH: Sabify sends the
//        browser back here after the user approves.
//   GET /api/auth/callback?error=access_denied   → user denied / cancelled.
//
// This URL must match SABIFY_REDIRECT_URI exactly, and must be registered as
// an allowed redirect URI on the AttendX OAuth client inside Sabify.

import { redirect, error } from '@sveltejs/kit';
import type { RequestEvent } from '@sveltejs/kit';
import { timingSafeEqual } from 'node:crypto';
import { dev } from '$app/environment';
import {
	buildAuthorizeUrl,
	createPkceAttempt,
	exchangeCodeForUserinfo,
	findOrCreateUserFromSabify,
	type PkceAttempt,
	type SabifyTokenPair
} from '$lib/server/sabifySso';
import {
	generateSessionToken,
	createSession,
	setSessionTokenCookie
} from '$lib/server/session';

const ATTEMPT_COOKIE = 'sabify_sso_attempt';
const ATTEMPT_COOKIE_PATH = '/api/auth';

function safeEqual(a: string, b: string): boolean {
	const ab = Buffer.from(a);
	const bb = Buffer.from(b);
	return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export async function GET(event: RequestEvent) {
	const { url, cookies } = event;

	// ── START: no OAuth params at all → begin a new sign-in ──────────────────
	if (
		!url.searchParams.has('code') &&
		!url.searchParams.has('state') &&
		!url.searchParams.has('error')
	) {
		const attempt = createPkceAttempt();

		// 'lax' so the cookie is sent on the top-level GET redirect back from
		// Sabify (cross-site navigation — 'strict' would drop it).
		cookies.set(ATTEMPT_COOKIE, JSON.stringify(attempt), {
			httpOnly: true,
			secure: true,
			sameSite: 'lax',
			maxAge: 60 * 10, // matches Sabify's authorization code TTL
			path: ATTEMPT_COOKIE_PATH
		});

		throw redirect(302, buildAuthorizeUrl(attempt));
	}

	// ── FINISH ───────────────────────────────────────────────────────────────
	// The attempt cookie is single-use: read it, then clear it whatever happens.
	const rawAttempt = cookies.get(ATTEMPT_COOKIE);
	cookies.delete(ATTEMPT_COOKIE, { path: ATTEMPT_COOKIE_PATH });

	// ── Deny / cancel ────────────────────────────────────────────────────────
	const oauthError = url.searchParams.get('error');
	if (oauthError) {
		console.warn('[sabify-callback] user denied or OAuth error:', oauthError);
		throw redirect(302, '/signin');
	}

	// ── Validate params ──────────────────────────────────────────────────────
	const code = url.searchParams.get('code');
	const state = url.searchParams.get('state');

	if (!code || !state || !rawAttempt) {
		console.error('[sabify-callback] missing params:', {
			code: !!code,
			state: !!state,
			attemptCookie: !!rawAttempt
		});
		throw error(400, 'Missing or expired sign-in attempt. Please try again.');
	}

	let attempt: PkceAttempt;
	try {
		attempt = JSON.parse(rawAttempt);
	} catch {
		console.error('[sabify-callback] malformed attempt cookie');
		throw error(400, 'Malformed sign-in attempt. Please try again.');
	}

	if (
		typeof attempt?.state !== 'string' ||
		typeof attempt?.codeVerifier !== 'string' ||
		!safeEqual(state, attempt.state)
	) {
		console.error('[sabify-callback] state mismatch or invalid attempt');
		throw error(400, 'Sign-in request could not be verified. Please try again.');
	}

	// ── Token exchange + userinfo ────────────────────────────────────────────
	let pair: SabifyTokenPair;
	try {
		pair = await exchangeCodeForUserinfo(code, attempt.codeVerifier);
	} catch (err) {
		const message = err instanceof Error ? err.message : String(err);
		console.error('[sabify-callback] token exchange failed:', message);

		if (dev) throw error(502, `Sabify SSO failed: ${message}`);
		if (event.locals.user) throw redirect(302, '/dashboard');
		throw error(502, 'Could not complete sign-in with Sabify. Please try again.');
	}

	// ── Find or provision the local AttendX user ─────────────────────────────
	let dbUser: Awaited<ReturnType<typeof findOrCreateUserFromSabify>>;
	try {
		dbUser = await findOrCreateUserFromSabify(pair);
	} catch (err) {
		console.error(
			'[sabify-callback] findOrCreateUser failed:',
			err instanceof Error ? err.message : err
		);
		throw error(502, 'Could not create your account. Please try again.');
	}

	if (!dbUser) {
		console.error('[sabify-callback] findOrCreateUserFromSabify returned nothing');
		throw error(502, 'Could not load your account. Please try again.');
	}

	// ── Create the AttendX session (same helpers as password login) ──────────
	const sessionToken = generateSessionToken();
	const sessionRecord = await createSession(sessionToken, dbUser.id, event);
	setSessionTokenCookie(event, sessionToken, sessionRecord.expiresAt);

	throw redirect(302, '/dashboard');
}