// INTENDED PATH: src/routes/(app)/profile/+page.server.ts
//
// Sabify token is used only on the server for fetchSabifyProfile.
// Nothing returned to the client contains sabifyApiToken.

import { fail, type Actions } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getDbClient } from '$lib/server/db';
import { institution, user } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';
import { decryptData, encryptData } from '$lib/server/encryption';
import { scrubSecrets } from '$lib/server/publicUser';
import { cachedSabifyProfile } from '$lib/server/cache/reads';

export interface SabifyProfile {
	id: string;
	surName: string | null;
	firstName: string | null;
	otherName: string | null;
	email: string | null;
	avatar: string | null;
	role: string | null;
	matricNumber: string | null;
	jambRegNo: string | null;
	bio: string | null;
	dateOfBirth: string | null;
	state: string | null;
	lga: string | null;
	address: string | null;
	level: number | string | null;
	department: string | null;
	college: string | null;
	university: string | null;
	universityAbbr: string | null;
}

function buildDisplayName(parts: {
	surName?: string | null;
	firstName?: string | null;
	otherName?: string | null;
	fallback?: string;
}): string {
	const joined = [parts.surName, parts.firstName, parts.otherName]
		.filter(Boolean)
		.join(' ')
		.trim();
	return joined || parts.fallback || '';
}

function initialsFrom(name: string): string {
	if (!name) return '?';
	return name
		.split(/\s+/)
		.map((n) => n[0])
		.join('')
		.toUpperCase()
		.slice(0, 2);
}

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) {
		return scrubSecrets({
			profile: null,
			hasSabifyLinked: false,
			profileLocked: false
		});
	}

	const db = await getDbClient();
	const [dbUser] = await db.select().from(user).where(eq(user.id, locals.user.id)).limit(1);

	if (!dbUser) {
		return scrubSecrets({
			profile: null,
			hasSabifyLinked: false,
			profileLocked: false
		});
	}

	// Token stays on the server — only used for this fetch
	const token = dbUser.sabifyApiToken;
	const hasSabifyLinked = !!token;
	// Cached per student (shared with the dashboard); a failed fetch is never cached.
	const sabify = token
		? ((await cachedSabifyProfile(dbUser.id, token, 8000)) as SabifyProfile | null)
		: null;

	if (hasSabifyLinked && sabify) {
		const name = buildDisplayName({
			surName: sabify.surName,
			firstName: sabify.firstName,
			otherName: sabify.otherName,
			fallback: dbUser.email
		});

		return scrubSecrets({
			profile: {
				id: dbUser.id,
				name,
				surname: sabify.surName ?? '',
				firstname: sabify.firstName ?? '',
				othername: sabify.otherName ?? '',
				email: sabify.email ?? dbUser.email,
				phone: dbUser.phone ? decryptData(dbUser.phone) : '',
				matricNumber: sabify.matricNumber ?? null,
				jambRegNo: sabify.jambRegNo ?? null,
				role: (sabify.role ?? dbUser.role)?.toString().toLowerCase() ?? dbUser.role,
				college: sabify.college ?? null,
				department: sabify.department ?? null,
				level: sabify.level != null ? String(sabify.level) : null,
				bio: sabify.bio ?? '',
				dateOfBirth: sabify.dateOfBirth ?? null,
				state: sabify.state ?? '',
				lga: sabify.lga ?? '',
				address: sabify.address ?? '',
				secondaryPhone: '',
				secondaryEmail: '',
				initials: initialsFrom(name),
				avatar: sabify.avatar ?? null,
				institution: sabify.university
					? {
							name: sabify.university,
							slug: sabify.universityAbbr ?? 'sabify'
						}
					: null
			},
			hasSabifyLinked: true,
			profileLocked: true
			// deliberately no `sabify` mirror object — profile already has display fields
		});
	}

	let instRecord;
	if (dbUser.institutionId) {
		[instRecord] = await db
			.select()
			.from(institution)
			.where(eq(institution.id, dbUser.institutionId))
			.limit(1);
	}

	const decryptedName = dbUser.name ? decryptData(dbUser.name) : '';
	const name = decryptedName || dbUser.email;

	return scrubSecrets({
		profile: {
			id: dbUser.id,
			name,
			surname: dbUser.surname ? decryptData(dbUser.surname) : '',
			firstname: dbUser.firstname ? decryptData(dbUser.firstname) : '',
			othername: dbUser.othername ? decryptData(dbUser.othername) : '',
			email: dbUser.email,
			phone: dbUser.phone ? decryptData(dbUser.phone) : '',
			matricNumber: dbUser.matricNumber ? decryptData(dbUser.matricNumber) : null,
			jambRegNo: dbUser.jambRegNo ? decryptData(dbUser.jambRegNo) : null,
			role: dbUser.role,
			college: dbUser.college,
			department: dbUser.department,
			level: dbUser.level,
			bio: dbUser.bio ?? '',
			dateOfBirth: null,
			state: dbUser.state ?? '',
			lga: dbUser.lga ?? '',
			address: dbUser.address ? decryptData(dbUser.address) : '',
			secondaryPhone: dbUser.secondaryPhone ? decryptData(dbUser.secondaryPhone) : '',
			secondaryEmail: dbUser.secondaryEmail ?? '',
			initials: initialsFrom(name),
			avatar: dbUser.avatar ?? null,
			institution: instRecord
				? { name: instRecord.name, slug: instRecord.slug }
				: null
		},
		hasSabifyLinked,
		profileLocked: false
	});
};

export const actions: Actions = {
	default: async ({ request, locals }) => {
		if (!locals.user) {
			return fail(401, { message: 'Unauthorized' });
		}

		const db = await getDbClient();
		const [dbUser] = await db
			.select({ sabifyApiToken: user.sabifyApiToken })
			.from(user)
			.where(eq(user.id, locals.user.id))
			.limit(1);

		if (dbUser?.sabifyApiToken) {
			return fail(403, {
				message:
					'This profile is managed by Sabify. Update it there, then sign in again to refresh.'
			});
		}

		const formData = await request.formData();
		const bio = formData.get('bio')?.toString() ?? '';
		const state = formData.get('state')?.toString() ?? '';
		const lga = formData.get('lga')?.toString() ?? '';
		const address = formData.get('address')?.toString() ?? '';
		const secondaryPhone = formData.get('secondaryPhone')?.toString() ?? '';
		const secondaryEmail = formData.get('secondaryEmail')?.toString() ?? '';

		try {
			await db
				.update(user)
				.set({
					bio,
					state,
					lga,
					address: address ? encryptData(address) : null,
					secondaryPhone: secondaryPhone ? encryptData(secondaryPhone) : null,
					secondaryEmail
				})
				.where(eq(user.id, locals.user.id));
			return { success: true, message: 'Profile updated successfully.' };
		} catch (err) {
			console.error('Profile update error:', err);
			return fail(500, { message: 'Failed to update profile information.' });
		}
	}
};