// src/lib/server/cache/keys.ts (Nowra)
// Centralized cache key builders + TTLs.
//
// Trimmed from Sabify's keys.ts: Nowra has no payments, vault, safety, SabiPoints, games, IAM,
// announcements or catalogue, so only what api-cache.ts needs lives here. Add a builder when a
// new cached feature needs one.

export const TTL = {
	SHORT: 60,
	MEDIUM: 60 * 15,
	LONG: 60 * 60 * 6,
	DAY: 60 * 60 * 24,
	WEEK: 60 * 60 * 24 * 7,
	MONTH: 60 * 60 * 24 * 30,
} as const;

export const cacheKeys = {
	// ── Versioned API response cache (see cache/api-cache.ts) ─────────────
	apiUserVersion: (userId: string, domain: string) => `api:ver:user:${domain}:${userId}`,
	apiUniversityVersion: (universityId: string) => `api:ver:uni:${universityId}`,
	apiUser: (userId: string, domain: string, version: string, parts: string) =>
		`api:user:${domain}:${userId}:${version}:${parts}`,

	// Shared (not per-student) entries: dashboards, admin lists, venues. `scope` is ALWAYS built
	// on the server from the signed-in user's university, never from request input.
	apiScopeVersion: (scope: string) => `api:ver:scope:${scope}`,
	apiShared: (scope: string, version: string, name: string, parts: string) =>
		`api:shared:${scope}:${version}:${name}:${parts}`,
} as const;