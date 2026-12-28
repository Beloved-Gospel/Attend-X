// INTENDED PATH: src/lib/server/publicUser.ts
//
// Strip secrets before any user-shaped object is returned from a load()
// or put into data that SvelteKit serializes to the browser.
//
// NEVER include: passwordHash, sabifyApiToken, faceEmbedding, raw session tokens.

import type { user as userTable } from '$lib/server/db/schema';

/** DB row shape (or partial). We only pick known safe fields. */
export type DbUserRow = typeof userTable.$inferSelect;

/** Safe subset safe to ship to the client (hydration / page data). */
export type PublicUser = {
	id: string;
	institutionId: string | null;
	role: string;
	name: string | null;
	surname: string | null;
	firstname: string | null;
	othername: string | null;
	email: string;
	phone: string | null;
	emailVerified: boolean;
	matricNumber: string | null;
	jambRegNo: string | null;
	college: string | null;
	department: string | null;
	level: string | null;
	theme: string;
	bio: string | null;
	state: string | null;
	lga: string | null;
	address: string | null;
	secondaryPhone: string | null;
	secondaryEmail: string | null;
	avatar: string | null;
	updatedAt: Date | string;
	createdAt: Date | string;
	/** True if a Sabify API token exists server-side — never the token itself */
	hasSabifyLinked: boolean;
	/** Optional: expose Sabify subject id only if you need it in UI; prefer false */
	sabifyUserId?: string | null;
};

const SECRET_KEYS = new Set([
	'passwordHash',
	'password_hash',
	'sabifyApiToken',
	'sabify_api_token',
	'faceEmbedding',
	'face_embedding',
	'token',
	'accessToken',
	'refreshToken',
	'sessionToken'
]);

/**
 * Map a DB user (or any bag of fields) to a client-safe PublicUser.
 * Unknown / secret keys are dropped.
 */
export function toPublicUser(
	u: Partial<DbUserRow> & Record<string, unknown>,
	opts?: { includeSabifyUserId?: boolean }
): PublicUser {
	return {
		id: String(u.id),
		institutionId: (u.institutionId as string | null) ?? null,
		role: String(u.role ?? 'student'),
		name: (u.name as string | null) ?? null,
		surname: (u.surname as string | null) ?? null,
		firstname: (u.firstname as string | null) ?? null,
		othername: (u.othername as string | null) ?? null,
		email: String(u.email ?? ''),
		phone: (u.phone as string | null) ?? null,
		emailVerified: Boolean(u.emailVerified),
		matricNumber: (u.matricNumber as string | null) ?? null,
		jambRegNo: (u.jambRegNo as string | null) ?? null,
		college: (u.college as string | null) ?? null,
		department: (u.department as string | null) ?? null,
		level: (u.level as string | null) ?? null,
		theme: String(u.theme ?? 'light'),
		bio: (u.bio as string | null) ?? null,
		state: (u.state as string | null) ?? null,
		lga: (u.lga as string | null) ?? null,
		address: (u.address as string | null) ?? null,
		secondaryPhone: (u.secondaryPhone as string | null) ?? null,
		secondaryEmail: (u.secondaryEmail as string | null) ?? null,
		avatar: (u.avatar as string | null) ?? null,
		updatedAt: (u.updatedAt as Date | string) ?? new Date().toISOString(),
		createdAt: (u.createdAt as Date | string) ?? new Date().toISOString(),
		hasSabifyLinked: Boolean(u.sabifyApiToken),
		...(opts?.includeSabifyUserId
			? { sabifyUserId: (u.sabifyUserId as string | null) ?? null }
			: {})
	};
}

/**
 * Deep-scrub any object before returning from load (defense in depth).
 * Removes known secret keys at every level (shallow + one nested user bag).
 */
export function scrubSecrets<T>(value: T): T {
	if (value == null || typeof value !== 'object') return value;

	if (Array.isArray(value)) {
		return value.map((item) => scrubSecrets(item)) as T;
	}

	const out: Record<string, unknown> = {};
	for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
		if (SECRET_KEYS.has(k)) continue;
		if (v != null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date)) {
			out[k] = scrubSecrets(v);
		} else {
			out[k] = v;
		}
	}
	return out as T;
}

/**
 * For hooks / layout: take locals.user (may be full row) → public only.
 */
export function publicLocalsUser(
	u: (Partial<DbUserRow> & Record<string, unknown>) | null | undefined
): PublicUser | null {
	if (!u?.id) return null;
	return toPublicUser(u);
}
