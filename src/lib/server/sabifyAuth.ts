// src/lib/server/sabifyAuth.ts
//
// Silent refresh of the Sabify profile:read API token using the stored
// OAuth refresh_token. Called by sabifyCourses.ts when any /api/v1/me/*
// request returns 401 or 403.
//

// Flow:
//   1. Load sabifyRefreshToken + sabifyApiToken from DB.
//   2. POST /oauth/token (form-encoded) → new access_token.
//   3. provisionProfileApiToken → ProvisionResult (fresh or reused).
//   4. Persist whatever changed; return the live sbfy_... token.
//

// Return value:
//   string  → the live API token (new or the existing stored one)
//   null    → refresh impossible (no refresh_token, network error, Sabify
//              rejected the refresh_token as expired/revoked)

import { env } from '$env/dynamic/private';
import { eq } from 'drizzle-orm';
import { getDbClient } from '$lib/server/db';
import { user } from '$lib/server/db/schema';
import { provisionProfileApiToken } from '$lib/server/sabifySso';
import { bumpUserApi } from '$lib/server/cache/api-cache';

const SABIFY_BASE_URL  = env.SABIFY_BASE_URL;
const CLIENT_ID        = env.SABIFY_CLIENT_ID;
const CLIENT_SECRET    = env.SABIFY_CLIENT_SECRET;

export async function refreshSabifyApiToken(userId: string): Promise<string | null> {
	if (!SABIFY_BASE_URL || !CLIENT_ID || !CLIENT_SECRET) return null;

	const db = await getDbClient();

	// Fetch both tokens in one query — we need sabifyApiToken so we can
	// pass the currently stored copy to provisionProfileApiToken.
	const [row] = await db
		.select({
			sabifyRefreshToken: user.sabifyRefreshToken,
			sabifyApiToken:     user.sabifyApiToken,
		})
		.from(user)
		.where(eq(user.id, userId))
		.limit(1);

	if (!row?.sabifyRefreshToken) return null;

	try {
		// ── Step 1: exchange refresh_token for a new access_token ────────────
		// Use form-encoding — consistent with sabifySso.ts and Sabify's parseBody.
		const tokenRes = await fetch(new URL('/oauth/token', SABIFY_BASE_URL), {
			method:  'POST',
			headers: {
				'Content-Type': 'application/x-www-form-urlencoded',
				'Accept':       'application/json',
			},
			body: JSON.stringify({
				grant_type:    'refresh_token',
				client_id:     CLIENT_ID,
				client_secret: CLIENT_SECRET,
				refresh_token: row.sabifyRefreshToken,
			}),
			signal: AbortSignal.timeout(12_000),
		});

		if (!tokenRes.ok) {
			// refresh_token expired or revoked — student must re-login via SSO.
			console.warn('[sabify-auth] refresh_token rejected by Sabify:', tokenRes.status);
			return null;
		}

		const tokenBody = (await tokenRes.json()) as {
			access_token?:  string;
			refresh_token?: string;
		};

		if (!tokenBody.access_token) return null;

		// ── Step 2: provision (or confirm) the profile:read API token ────────
		//
		// provisionProfileApiToken handles both cases:
		//   { fresh: true,  token }           → Sabify issued a new token
		//   { fresh: false, tokenId, prefix } → existing token confirmed; keep stored copy
		//
		// Passing row.sabifyApiToken lets it self-heal the "reused but we lost
		// our copy" edge case (DELETE + POST to get the raw token again).
		const provision = await provisionProfileApiToken(
			tokenBody.access_token,
			row.sabifyApiToken ?? null,
		);

		// The live token to return to sabifyCourses.ts and persist.
		const liveApiToken = provision.fresh
			? provision.token
			: (row.sabifyApiToken ?? null);

		// fresh=false but stored copy is null means self-heal should have
		// run inside provisionProfileApiToken. If it still failed, bail.
		if (!liveApiToken) {
			console.error('[sabify-auth] live API token is null after provisioning');
			return null;
		}

		// ── Step 3: persist whatever changed ─────────────────────────────────
		await db
			.update(user)
			.set({
				// Only overwrite sabifyApiToken when Sabify issued a new one.
				...(provision.fresh ? { sabifyApiToken: provision.token } : {}),
				// Always rotate our stored refresh_token when Sabify gives a new one.
				...(tokenBody.refresh_token
					? { sabifyRefreshToken: tokenBody.refresh_token }
					: {}),
				updatedAt: new Date(),
			})
			.where(eq(user.id, userId));

		if (provision.fresh) await bumpUserApi(userId, 'profile', 'catalog');

		return liveApiToken;
	} catch (err) {
		console.error('[sabify-auth] unexpected error during token refresh:', err);
		return null;
	}
}

// ── Fresh OAuth access token (for calls that need the OAuth token itself) ────
//
// Sabify's face endpoints (/api/v1/face/*) take the OAuth *access token* —
// not the permanent sbfy_ profile token. Access tokens are short-lived, so
// mint a fresh one from the stored refresh_token and rotate the refresh_token
// if Sabify issues a new one.
//
// Returns null when the student has to sign in with Sabify again (no refresh
// token, or Sabify rejected it).

export async function getSabifyAccessToken(userId: string): Promise<string | null> {
	if (!SABIFY_BASE_URL || !CLIENT_ID || !CLIENT_SECRET) return null;

	const db = await getDbClient();
	const [row] = await db
		.select({ sabifyRefreshToken: user.sabifyRefreshToken })
		.from(user)
		.where(eq(user.id, userId))
		.limit(1);

	if (!row?.sabifyRefreshToken) return null;

	try {
		const res = await fetch(new URL('/oauth/token', SABIFY_BASE_URL), {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
			body: JSON.stringify({
				grant_type: 'refresh_token',
				client_id: CLIENT_ID,
				client_secret: CLIENT_SECRET,
				refresh_token: row.sabifyRefreshToken
			}),
			signal: AbortSignal.timeout(12_000)
		});

		if (!res.ok) {
			console.warn('[sabify-auth] access-token refresh rejected:', res.status);
			return null;
		}

		const body = (await res.json()) as { access_token?: string; refresh_token?: string };
		if (!body.access_token) return null;

		if (body.refresh_token && body.refresh_token !== row.sabifyRefreshToken) {
			await db
				.update(user)
				.set({ sabifyRefreshToken: body.refresh_token, updatedAt: new Date() })
				.where(eq(user.id, userId));
		}

		return body.access_token;
	} catch (err) {
		console.error('[sabify-auth] access-token refresh failed:', err);
		return null;
	}
}