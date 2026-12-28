// INTENDED PATH: src/lib/server/resolveInstitution.ts
//
// Map Sabify university → AttendX institution and attach to the user
// when institutionId is still null (typical right after SSO).

import { getDbClient } from '$lib/server/db';
import { institution, user } from '$lib/server/db/schema';
import { eq, sql } from 'drizzle-orm';
import { env } from '$env/dynamic/private';

const SABIFY_BASE_URL = env.SABIFY_BASE_URL;

export type SabifyUniversityHint = {
	university?: string | null;
	universityAbbr?: string | null;
};

/**
 * Fetch university name/abbr from Sabify /api/v1/me using the stored API token.
 */
export async function fetchSabifyUniversity(
	sabifyApiToken: string
): Promise<SabifyUniversityHint | null> {
	if (!SABIFY_BASE_URL || !sabifyApiToken) return null;
	try {
		const res = await fetch(new URL('/api/v1/me', SABIFY_BASE_URL), {
			headers: {
				Authorization: `Bearer ${sabifyApiToken}`,
				Accept: 'application/json'
			},
			signal: AbortSignal.timeout(8000)
		});
		if (!res.ok) return null;
		const data = (await res.json()) as SabifyUniversityHint;
		return {
			university: data.university ?? null,
			universityAbbr: data.universityAbbr ?? null
		};
	} catch {
		return null;
	}
}

function slugify(input: string): string {
	return input
		.toLowerCase()
		.trim()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '')
		.slice(0, 64);
}

/**
 * Find an existing institution by name / slug / abbreviation, or create one
 * from the Sabify university label.
 */
export async function findOrCreateInstitutionFromSabify(
	hint: SabifyUniversityHint
): Promise<string | null> {
	const name = (hint.university ?? '').trim();
	const abbr = (hint.universityAbbr ?? '').trim();
	if (!name && !abbr) return null;

	const db = await getDbClient();

	// Match by exact name (case-insensitive) or slug
	const slug = slugify(abbr || name);
	const [bySlug] = await db
		.select({ id: institution.id })
		.from(institution)
		.where(eq(institution.slug, slug))
		.limit(1);
	if (bySlug) return bySlug.id;

	if (name) {
		const rows = await db
			.select({ id: institution.id, name: institution.name })
			.from(institution);
		const hit = rows.find(
			(r) => r.name.trim().toLowerCase() === name.toLowerCase()
		);
		if (hit) return hit.id;
	}

	// Create institution from Sabify university
	const displayName = name || abbr || 'Sabify University';
	const [created] = await db
		.insert(institution)
		.values({
			name: displayName,
			slug: slug || `inst-${Date.now()}`
		})
		.returning({ id: institution.id });

	return created.id;
}

/**
 * If the user has no institutionId but has a Sabify token, resolve university
 * from Sabify and set user.institutionId. Returns the resolved id (or null).
 *
 * Safe to call on every courses-reg / courses load — no-ops when already set.
 */
export async function ensureUserInstitutionFromSabify(
	userId: string,
	opts: {
		institutionId: string | null;
		sabifyApiToken: string | null;
	}
): Promise<string | null> {
	if (opts.institutionId) return opts.institutionId;
	if (!opts.sabifyApiToken) return null;

	const hint = await fetchSabifyUniversity(opts.sabifyApiToken);
	if (!hint) return null;

	const institutionId = await findOrCreateInstitutionFromSabify(hint);
	if (!institutionId) return null;

	const db = await getDbClient();
	await db
		.update(user)
		.set({ institutionId, updatedAt: new Date() })
		.where(eq(user.id, userId));

	

	return institutionId;
}
