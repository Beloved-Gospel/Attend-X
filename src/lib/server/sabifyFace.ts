// src/lib/server/sabifyFace.ts
//
// AttendX side of Sabify's hosted face verification (purpose: "attendance").
//
//   startFaceVerification  → POST {SABIFY}/api/v1/face/verifications
//        returns verify_url; the student's browser goes there to capture.
//   finishFaceVerification → POST {SABIFY}/api/v1/face/verifications/redeem
//        called from /api/face/return?state=<nonce>; collects the outcome once.
//
// Both calls use the student's OAuth access token (scope face:verify), minted
// from the stored refresh_token. AttendX never sees or stores any face data:
// only the nonce, the ticket and the final result.

import { randomBytes } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { env } from '$env/dynamic/private';
import { getDbClient } from '$lib/server/db';
import { faceVerification, user } from '$lib/server/db/schema';
import { getSabifyAccessToken } from '$lib/server/sabifyAuth';
import { bumpUserApi } from '$lib/server/cache/api-cache';

const SABIFY_BASE_URL = env.SABIFY_BASE_URL;

export type FaceStatus =
	| 'MATCH'
	| 'NO_MATCH'
	| 'LIVENESS_FAILED'
	| 'NOT_ENROLLED'
	| 'RATE_LIMITED'
	| 'ERROR'
	| 'EXPIRED'
	| 'NEEDS_SIGN_IN'
	| 'PENDING';

const SABIFY_RESULTS = new Set<FaceStatus>([
	'MATCH',
	'NO_MATCH',
	'LIVENESS_FAILED',
	'NOT_ENROLLED',
	'RATE_LIMITED'
]);

// Must EXACTLY match a redirect URI registered for the AttendX client in Sabify.
function returnUri(origin: string): string {
	return env.SABIFY_FACE_RETURN_URI ?? `${origin}/api/face/return`;
}

// ── Start ────────────────────────────────────────────────────────────────────

export type StartResult =
	| { ok: true; verifyUrl: string }
	| {
			ok: false;
			reason: 'not_enrolled' | 'needs_sign_in' | 'rate_limited' | 'unavailable';
			enrolUrl?: string;
	  };

export async function startFaceVerification(args: {
	userId: string;
	attendanceSessionId: string;
	origin: string;
}): Promise<StartResult> {
	if (!SABIFY_BASE_URL) return { ok: false, reason: 'unavailable' };

	const accessToken = await getSabifyAccessToken(args.userId);
	if (!accessToken) return { ok: false, reason: 'needs_sign_in' };

	// 32 chars of [A-Za-z0-9_-] — inside Sabify's 16–128 nonce rule.
	const nonce = randomBytes(24).toString('base64url');

	let res: Response;
	try {
		res = await fetch(new URL('/api/v1/face/verifications', SABIFY_BASE_URL), {
			method: 'POST',
			headers: {
				Authorization: `Bearer ${accessToken}`,
				'Content-Type': 'application/json',
				Accept: 'application/json'
			},
			body: JSON.stringify({
				purpose: 'attendance',
				nonce,
				return_uri: returnUri(args.origin)
			}),
			signal: AbortSignal.timeout(12_000)
		});
	} catch (err) {
		console.error('[sabify-face] start request failed:', err);
		return { ok: false, reason: 'unavailable' };
	}

	const body = (await res.json().catch(() => null)) as {
		ticket?: string;
		verify_url?: string;
		error?: string;
		enrol_url?: string;
	} | null;

	if (res.status === 409 && body?.error === 'not_enrolled') {
		return { ok: false, reason: 'not_enrolled', enrolUrl: body.enrol_url };
	}
	// 401/403: token expired, or granted before face:verify existed — sign in again.
	if (res.status === 401 || res.status === 403) return { ok: false, reason: 'needs_sign_in' };
	if (res.status === 429) return { ok: false, reason: 'rate_limited' };
	if (!res.ok || !body?.ticket || !body.verify_url) {
		console.error('[sabify-face] start failed:', res.status, body?.error);
		return { ok: false, reason: 'unavailable' };
	}

	const db = await getDbClient();
	await db.insert(faceVerification).values({
		nonce,
		ticket: body.ticket,
		userId: args.userId,
		attendanceSessionId: args.attendanceSessionId
	});

	return { ok: true, verifyUrl: body.verify_url };
}

// ── Finish ───────────────────────────────────────────────────────────────────

export interface FinishResult {
	/** The attendance session the verification was started for. */
	sessionId: string;
	status: FaceStatus;
}

/**
 * Collect the outcome for `nonce`. Idempotent: the first definitive answer is
 * stored, so refreshing the return URL gives the same result. Returns null for
 * an unknown nonce or one that belongs to another student.
 */
export async function finishFaceVerification(
	nonce: string,
	userId: string
): Promise<FinishResult | null> {
	const db = await getDbClient();

	const [row] = await db
		.select()
		.from(faceVerification)
		.where(and(eq(faceVerification.nonce, nonce), eq(faceVerification.userId, userId)))
		.limit(1);

	if (!row) return null;

	const sessionId = row.attendanceSessionId;

	// Already collected — same answer every time.
	if (row.status !== 'PENDING') return { sessionId, status: row.status as FaceStatus };
	if (!row.ticket || !SABIFY_BASE_URL) return { sessionId, status: 'ERROR' };

	const accessToken = await getSabifyAccessToken(userId);
	if (!accessToken) return { sessionId, status: 'NEEDS_SIGN_IN' };

	const persist = async (status: FaceStatus): Promise<FinishResult> => {
		await db
			.update(faceVerification)
			.set({ status, ticket: null, completedAt: new Date() })
			.where(eq(faceVerification.id, row.id));
		// A stored result can prove an enrolment: drop the cached face flag.
		await bumpUserApi(userId, 'face');
		return { sessionId, status };
	};

	let res: Response;
	try {
		res = await fetch(new URL('/api/v1/face/verifications/redeem', SABIFY_BASE_URL), {
			method: 'POST',
			headers: {
				Authorization: `Bearer ${accessToken}`,
				'Content-Type': 'application/json',
				Accept: 'application/json'
			},
			body: JSON.stringify({ ticket: row.ticket }),
			signal: AbortSignal.timeout(12_000)
		});
	} catch (err) {
		console.error('[sabify-face] redeem request failed:', err);
		return { sessionId, status: 'ERROR' }; // transient: not stored, can be retried
	}

	// Student hasn't finished on Sabify yet; the ticket is NOT consumed.
	if (res.status === 409) return { sessionId, status: 'PENDING' };
	if (res.status === 401 || res.status === 403) return { sessionId, status: 'NEEDS_SIGN_IN' };

	if (res.status === 404 || res.status === 410) {
		// A concurrent request may have just redeemed it — prefer its stored answer.
		const [again] = await db
			.select({ status: faceVerification.status })
			.from(faceVerification)
			.where(eq(faceVerification.id, row.id))
			.limit(1);
		if (again && again.status !== 'PENDING') {
			return { sessionId, status: again.status as FaceStatus };
		}
		return persist('EXPIRED');
	}

	const body = (await res.json().catch(() => null)) as {
		sub?: string;
		result?: string;
		nonce?: string;
	} | null;

	if (!res.ok || !body) {
		console.error('[sabify-face] redeem failed:', res.status);
		return { sessionId, status: 'ERROR' };
	}

	// Sabify requires the app to check both of these.
	const [account] = await db
		.select({ sabifyUserId: user.sabifyUserId })
		.from(user)
		.where(eq(user.id, userId))
		.limit(1);

	if (body.nonce !== row.nonce || !account?.sabifyUserId || body.sub !== account.sabifyUserId) {
		console.error('[sabify-face] redeem nonce/sub mismatch for user', userId);
		return persist('ERROR');
	}

	const result = body.result as FaceStatus;
	return persist(SABIFY_RESULTS.has(result) ? result : 'ERROR');
}

// ── Enrolment status ─────────────────────────────────────────────────────────

/**
 * Asks Sabify whether this student has a face enrolled.
 *   GET {SABIFY}/api/v1/face/status → 200 { enrolled: boolean }
 * Returns null when Sabify can't say (endpoint missing, sign-in needs
 * refreshing, network error), so the UI stays quiet instead of nagging.
 */
export async function getFaceEnrolledFromSabify(userId: string): Promise<boolean | null> {
	if (!SABIFY_BASE_URL) return null;

	const accessToken = await getSabifyAccessToken(userId);
	if (!accessToken) return null;

	try {
		const res = await fetch(new URL('/api/v1/face/status', SABIFY_BASE_URL), {
			headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
			signal: AbortSignal.timeout(6_000)
		});
		if (!res.ok) return null;

		const body = (await res.json().catch(() => null)) as { enrolled?: unknown } | null;
		return typeof body?.enrolled === 'boolean' ? body.enrolled : null;
	} catch (err) {
		console.error('[sabify-face] status request failed:', err);
		return null;
	}
}