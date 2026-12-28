// src/lib/server/sabifySso.ts
//
// Consumer side of "Sign in with Sabify" for AttendX.
// Ported from Nowra's sabifySso.ts, adapted to:
//   - Drizzle (getDbClient) instead of Prisma
//   - AttendX field names (matricNumber, name/surname/firstname, lowercase roles)
//   - AttendX session helpers (generateSessionToken / createSession / setSessionTokenCookie)
//
// Sabify is the single source of truth for identity AND role: the role is
// synced from Sabify on every login.
//
// The HTTP route (start + callback) lives in:
//   src/routes/api/auth/callback/+server.ts

import { randomBytes, createHash } from 'crypto';
import { env } from '$env/dynamic/private';
import { getDbClient } from '$lib/server/db';
import { user, institution } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';
import { hashPassword } from '$lib/server/password';
import { isPlatformRole, type Role } from '$lib/roles';
import { bumpUserApi } from '$lib/server/cache/api-cache';

// ── Config ───────────────────────────────────────────────────────────────────
const SABIFY_BASE_URL = env.SABIFY_BASE_URL;
const SABIFY_CLIENT_ID = env.SABIFY_CLIENT_ID;
const SABIFY_CLIENT_SECRET = env.SABIFY_CLIENT_SECRET;
const SABIFY_REDIRECT_URI = env.SABIFY_REDIRECT_URI;

for (const [name, value] of Object.entries({
	SABIFY_BASE_URL,
	SABIFY_CLIENT_ID,
	SABIFY_CLIENT_SECRET,
	SABIFY_REDIRECT_URI,
})) {
	if (!value) throw new Error(`${name} environment variable is not set`);
}

// Sabify maps these OAuth scopes to the API scopes on the permanent token
// (POST /api/v1/me/token). AttendX calls /me/registrations and /me/timetable,
// which need registrations:read and timetable:read — a token minted from
// 'profile email' alone gets 403 on both. Override with SABIFY_SCOPES if the
// scope names in Sabify's $lib/oauthScopes.ts differ. face:verify lets AttendX
// call /api/v1/face/* (the AttendX client must be allowed that scope in Sabify).
const SCOPES = env.SABIFY_SCOPES ?? 'profile email courses registrations timetable face:verify';

// ── PKCE ─────────────────────────────────────────────────────────────────────

export interface PkceAttempt {
	state: string;
	codeVerifier: string;
}

function base64url(input: Buffer): string {
	return input.toString('base64url');
}

export function createPkceAttempt(): PkceAttempt {
	return {
		state: base64url(randomBytes(24)),
		codeVerifier: base64url(randomBytes(32)),
	};
}

function codeChallengeFromVerifier(verifier: string): string {
	return createHash('sha256').update(verifier).digest('base64url');
}

export function buildAuthorizeUrl(attempt: PkceAttempt): string {
	const url = new URL('/oauth/authorize', SABIFY_BASE_URL);
	url.searchParams.set('client_id', SABIFY_CLIENT_ID!);
	url.searchParams.set('redirect_uri', SABIFY_REDIRECT_URI!);
	url.searchParams.set('response_type', 'code');
	url.searchParams.set('scope', SCOPES);
	url.searchParams.set('state', attempt.state);
	url.searchParams.set('code_challenge', codeChallengeFromVerifier(attempt.codeVerifier));
	url.searchParams.set('code_challenge_method', 'S256');
	return url.toString();
}

// ── Token exchange + identity fetch ──────────────────────────────────────────

export interface SabifyUserinfo {
	sub: string;
	name?: string;
	/** Sabify's primary role (STUDENT | COURSE_REP | ... | ADMIN | SUPER_ADMIN | OWNER). */
	sabifyRole?: string;
	/** Every role this person may use in AttendX (OWNER is appended for the platform owner). */
	sabifyRoles?: string[];
	/** Role of the first AttendX membership, else the Sabify role. */
	appRole?: string;
	appMemberships?: { role?: string; universityId?: string | null }[];
	/** Legacy name; Sabify does not send it, kept as a last fallback. */
	role?: string;
	matricNumber?: string | null;
	email?: string;
	surName?: string;
	firstName?: string;
	otherName?: string | null;
	universityId?: string | null;
	universityName?: string | null;
	universitySlug?: string | null;
	institutionId?: string | null;
	institutionName?: string | null;
}

export interface SabifyTokenPair {
	accessToken: string;
	refreshToken: string | null;
	userinfo: SabifyUserinfo;
}

export async function exchangeCodeForUserinfo(
	code: string,
	codeVerifier: string,
): Promise<SabifyTokenPair> {
	// JSON body — the same shape sabifyAuth.ts uses for the refresh grant.
	const tokenRes = await fetch(new URL('/oauth/token', SABIFY_BASE_URL), {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
		body: JSON.stringify({
			grant_type: 'authorization_code',
			client_id: SABIFY_CLIENT_ID!,
			client_secret: SABIFY_CLIENT_SECRET!,
			code,
			redirect_uri: SABIFY_REDIRECT_URI!,
			code_verifier: codeVerifier,   // ← required; was missing, caused 400
		}),
	});

	if (!tokenRes.ok) {
		const body = await tokenRes.text();
		throw new Error(`Sabify token exchange failed (${tokenRes.status}): ${body}`);
	}

	const tokenJson = (await tokenRes.json()) as {
		access_token: string;
		refresh_token?: string;
	};

	const { access_token, refresh_token } = tokenJson;

	const userinfoRes = await fetch(new URL('/oauth/userinfo', SABIFY_BASE_URL), {
		headers: { Authorization: `Bearer ${access_token}` },
	});

	if (!userinfoRes.ok) {
		const body = await userinfoRes.text();
		throw new Error(`Sabify userinfo fetch failed (${userinfoRes.status}): ${body}`);
	}

	const userinfo = (await userinfoRes.json()) as SabifyUserinfo;

	// Diagnostic: which fields did Sabify actually send? (keys only, no values)
	console.info('[sabify-sso] userinfo keys:', Object.keys(userinfo).join(', '));

	return {
		accessToken: access_token,
		refreshToken: refresh_token ?? null,
		userinfo,
	};
}

// ── Profile API token provisioning ───────────────────────────────────────────
//
// Sabify's POST /api/v1/me/token is idempotent:
//
//   201 { reused: false, token: "sbfy_..." }  → first login; persist the token
//   200 { reused: true,  prefix: "sbfy_..." } → live token exists; keep stored copy
//
// On 200 (reuse), the raw token is intentionally NOT returned — Sabify expects
// us to have stored it from the first 201. If we've lost our copy (DB wipe,
// first deploy after schema change), we call DELETE then POST to self-heal.
//
// Return value:
//   { fresh: true,  token }           → new raw token; caller must persist it
//   { fresh: false, tokenId, prefix } → existing token confirmed; keep stored copy
//   throws                            → provisioning failed; caller logs and continues

export type ProvisionResult =
	| { fresh: true; token: string }
	| { fresh: false; tokenId: string; prefix: string }

export async function provisionProfileApiToken(
	accessToken: string,
	currentStoredToken: string | null,
): Promise<ProvisionResult> {
	const doPost = (): Promise<Response> =>
		fetch(new URL('/api/v1/me/token', SABIFY_BASE_URL), {
			method: 'POST',
			headers: { Authorization: `Bearer ${accessToken}` },
		});

	let res = await doPost();

	if (!res.ok) {
		const body = await res.text();
		throw new Error(`Sabify token provisioning failed (${res.status}): ${body}`);
	}

	const body = (await res.json()) as {
		reused?: boolean;
		token?: string;
		tokenId?: string;
		prefix?: string;
		createdAt?: string;
	};

	if (body.reused === false && body.token) {
		// 201 — brand-new permanent token issued.
		return { fresh: true, token: body.token };
	}

	if (body.reused === true) {
		if (currentStoredToken) {
			// We have our copy — nothing to update.
			return { fresh: false, tokenId: body.tokenId!, prefix: body.prefix! };
		}

		// We lost our stored copy. Revoke on Sabify then re-provision.
		console.warn('[sabify-sso] reused token confirmed but no local copy — revoking and re-provisioning');

		await fetch(new URL('/api/v1/me/token', SABIFY_BASE_URL), {
			method: 'DELETE',
			headers: { Authorization: `Bearer ${accessToken}` },
		});

		res = await doPost();

		if (!res.ok) {
			const errBody = await res.text();
			throw new Error(`Sabify token re-provisioning failed (${res.status}): ${errBody}`);
		}

		const fresh = (await res.json()) as { reused?: boolean; token?: string };
		if (fresh.reused === false && fresh.token) {
			return { fresh: true, token: fresh.token };
		}

		throw new Error('Sabify token re-provisioning returned unexpected shape');
	}

	throw new Error(`Unexpected /api/v1/me/token response: ${JSON.stringify(body)}`);
}

// ── Role mapping ──────────────────────────────────────────────────────────────

// AttendX roles (see $lib/roles). `owner` is the platform role, shown in the UI as
// "Admin"; it belongs to no institution. Course reps keep their own roles: they see
// everything a student sees, plus the tools for assisting lecturers with attendance.
type AttendXRole = Role;

const ROLE_MAP: Record<string, AttendXRole> = {
	STUDENT: 'student',
	COURSE_REP: 'course_rep',
	ASSISTANT_COURSE_REP: 'assistant_course_rep',
	LECTURER: 'lecturer',
	ADMIN: 'institution_admin',
	INSTITUTION_ADMIN: 'institution_admin',
	OWNER: 'owner',
	// SUPER_ADMIN is not listed: it depends on whether Sabify gave a university id.
};

// Sabify sends the role as `sabifyRole` (primary), with `appRole` and `sabifyRoles`
// alongside; there is no plain `role` field. OWNER wins if it is among the granted
// roles (Sabify appends it so the platform owner is never mistaken for an
// institution admin).
function sabifyRoleOf(info: SabifyUserinfo): string | undefined {
	if (info.sabifyRoles?.some((r) => r?.toUpperCase() === 'OWNER')) return 'OWNER';
	return info.sabifyRole ?? info.appRole ?? info.role;
}

// Case/format-insensitive lookup. Returns null when Sabify sent no role or one
// we don't recognise, so callers can decide what to do.
//
// SUPER_ADMIN: with a working university id from Sabify -> institution_admin of
// that institution; without one -> owner (platform "Admin", no institution).
function resolveSabifyRole(
	sabifyRole: string | undefined,
	hasInstitution: boolean,
): AttendXRole | null {
	const key = sabifyRole?.trim().toUpperCase().replace(/[\s-]+/g, '_');
	if (!key) return null;
	if (key === 'SUPER_ADMIN') return hasInstitution ? 'institution_admin' : 'owner';
	return ROLE_MAP[key] ?? null;
}

// Used when creating a brand-new account.
function mapSabifyRole(sabifyRole: string | undefined, hasInstitution: boolean): AttendXRole {
	const resolved = resolveSabifyRole(sabifyRole, hasInstitution);
	if (!resolved) {
		console.warn('[sabify-sso] unmapped Sabify role, defaulting to student:', sabifyRole);
		return 'student';
	}
	return resolved;
}

// ── Institution upsert ───────────────────────────────────────────────────────
//
// Resolution order:
//   1. Match by sabifyUniversityId  → fast path for returning users; sync name/slug
//   2. Match by slug                → institution created manually before SSO; back-fill ID
//   3. Neither                      → create a new row

function slugify(input: string): string {
	return (
		input
			.toLowerCase()
			.trim()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-|-$/g, '')
			.slice(0, 64) || 'unknown'
	);
}

async function upsertInstitutionFromSabify(info: SabifyUserinfo) {
	const db = await getDbClient();

	const sabifyUniversityId = info.universityId ?? info.institutionId ?? null;
	const name = info.universityName ?? info.institutionName ?? 'Unknown Institution';
	const slug = info.universitySlug ?? slugify(name);

	if (!sabifyUniversityId) {
		// Staff with no university of their own may still have an AttendX membership
		// tied to one. Membership only carries the id (no name), so link to an
		// institution we already have; never create one from an id alone.
		const memberUniId = info.appMemberships?.find((m) => m.universityId)?.universityId ?? null;
		if (memberUniId) {
			const [known] = await db
				.select()
				.from(institution)
				.where(eq(institution.sabifyUniversityId, memberUniId))
				.limit(1);
			if (known) return known;
		}
		console.warn('[sabify-sso] userinfo contained no universityId — skipping institution upsert');
		return null;
	}

	// 1. Fast path — already linked
	const [byId] = await db
		.select()
		.from(institution)
		.where(eq(institution.sabifyUniversityId, sabifyUniversityId))
		.limit(1);

	if (byId) {
		const [updated] = await db
			.update(institution)
			.set({ name, slug, updatedAt: new Date() })
			.where(eq(institution.id, byId.id))
			.returning();
		return updated;
	}

	// 2. Manual row — back-fill the Sabify ID
	const [bySlug] = await db
		.select()
		.from(institution)
		.where(eq(institution.slug, slug))
		.limit(1);

	if (bySlug) {
		const [updated] = await db
			.update(institution)
			.set({ sabifyUniversityId, name, updatedAt: new Date() })
			.where(eq(institution.id, bySlug.id))
			.returning();
		return updated;
	}

	// 3. Brand-new institution
	const [created] = await db
		.insert(institution)
		.values({ name, slug, sabifyUniversityId })
		.returning();

	return created;
}

// ── Find or create the local AttendX account ─────────────────────────────────
//
// Resolution order:
//   1. sabifyUserId already linked
//   2. matricNumber matches existing account with no link → link it
//   3. email matches existing account with no link       → link it
//   4. Neither                                           → create new account
//
// After resolving:
//   - Institution ensured and attached
//   - Role synced from Sabify (the source of truth)
//   - Profile API token provisioned (reused if still valid; fresh only when Sabify says so)
//   - OAuth refresh_token kept in sync

export async function findOrCreateUserFromSabify(pair: SabifyTokenPair) {
	const db = await getDbClient();
	const { accessToken, userinfo: info } = pair;

	// 1. Ensure institution exists
	const inst = await upsertInstitutionFromSabify(info);

	// 2. Resolve existing user
	let existing: (typeof user.$inferSelect) | undefined;

	const [bySabifyId] = await db
		.select()
		.from(user)
		.where(eq(user.sabifyUserId, info.sub))
		.limit(1);
	existing = bySabifyId;

	if (!existing && info.matricNumber) {
		const [byMatric] = await db
			.select()
			.from(user)
			.where(eq(user.matricNumber, info.matricNumber))
			.limit(1);

		if (byMatric) {
			const [updated] = await db
				.update(user)
				.set({
					sabifyUserId: info.sub,
					...(inst && !byMatric.institutionId ? { institutionId: inst.id } : {}),
				})
				.where(eq(user.id, byMatric.id))
				.returning();
			existing = updated;
		}
	}

	if (!existing && info.email) {
		const [byEmail] = await db
			.select()
			.from(user)
			.where(eq(user.email, info.email.toLowerCase()))
			.limit(1);

		if (byEmail) {
			const [updated] = await db
				.update(user)
				.set({
					sabifyUserId: info.sub,
					...(inst && !byEmail.institutionId ? { institutionId: inst.id } : {}),
				})
				.where(eq(user.id, byEmail.id))
				.returning();
			existing = updated;
		}
	}

	// The role Sabify says this user has now (null = unknown, keep what we have).
	const incomingRole = resolveSabifyRole(sabifyRoleOf(info), !!inst);

	// Every role except owner / super_admin must belong to an institution.
	if (
		existing &&
		!isPlatformRole(incomingRole ?? existing.role) &&
		!inst &&
		!existing.institutionId
	) {
		throw new Error('Sabify did not provide an institution for this account');
	}

	// 3. Create brand-new account
	if (!existing) {
		const role = mapSabifyRole(sabifyRoleOf(info), !!inst);
		if (!isPlatformRole(role) && !inst) {
			throw new Error('Sabify did not provide an institution for this account');
		}

		const matricNumber = info.matricNumber ?? `SABIFY-${info.sub.slice(0, 10).toUpperCase()}`;
		const randomPassword = randomBytes(32).toString('hex');
		const displayName =
			info.name ||
			[info.firstName, info.surName].filter(Boolean).join(' ') ||
			matricNumber;

		const [created] = await db
			.insert(user)
			.values({
				email: (info.email ?? `${matricNumber.toLowerCase()}@sabify.local`).toLowerCase(),
				passwordHash: await hashPassword(randomPassword),
				role,
				name: displayName,
				surname: info.surName ?? null,
				firstname: info.firstName ?? null,
				othername: info.otherName ?? null,
				matricNumber,
				sabifyUserId: info.sub,
				// platform roles (owner) belong to no institution
				institutionId: isPlatformRole(role) ? null : (inst?.id ?? null),
				emailVerified: true,   // trusted via Sabify
			})
			.returning();

		existing = created;
	} else if (
		!isPlatformRole(incomingRole ?? existing.role) &&
		inst &&
		existing.institutionId !== inst.id
	) {
		// Keep institution in sync with what Sabify says
		const [updated] = await db
			.update(user)
			.set({ institutionId: inst.id })
			.where(eq(user.id, existing.id))
			.returning();
		existing = updated;
	}

	// 4. Provision (or confirm) the permanent profile:read API token.
	//
	// provisionProfileApiToken returns:
	//   { fresh: true,  token }           → new raw token; persist it
	//   { fresh: false, tokenId, prefix } → existing token confirmed; keep stored copy
	//
	// We pass the currently stored token so provisionProfileApiToken can detect
	// and self-heal the "reused but we lost our copy" edge case.
	const provision = await provisionProfileApiToken(
		accessToken,
		existing.sabifyApiToken ?? null,
	).catch((err) => {
		// Non-fatal — user can still log in to AttendX. Timetable/course
		// sync will fail until they log in again and provisioning succeeds.
		console.error('[sabify-sso] profile token provisioning failed:', err);
		return null;
	});

	// Only write sabifyApiToken when Sabify actually gave us a new raw token.
	const tokenUpdate = provision?.fresh === true
		? { sabifyApiToken: provision.token }
		: {};

	// Sabify is the source of truth for roles. Sync only when Sabify sent a role
	// we recognise, so a missing or unknown value never demotes anyone.
	const syncedRole = incomingRole;
	const roleUpdate =
		syncedRole && syncedRole !== existing.role ? { role: syncedRole } : {};

	const [updated] = await db
		.update(user)
		.set({
			...tokenUpdate,
			...roleUpdate,
			...(pair.refreshToken ? { sabifyRefreshToken: pair.refreshToken } : {}),
			updatedAt: new Date(),
		})
		.where(eq(user.id, existing.id))
		.returning();

	// A new API token means the cached Sabify profile / catalogue / face flag were loaded with
	// an old one (or for a different Sabify account): drop them.
	if (provision?.fresh === true) {
		await bumpUserApi(existing.id, 'profile', 'catalog', 'face');
	}

	return updated ?? existing;
}