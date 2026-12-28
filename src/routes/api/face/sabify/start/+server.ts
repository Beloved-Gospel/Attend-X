// src/routes/api/face/sabify/start/+server.ts
//
// POST { latitude, longitude }
//   → { ok: true, verifyUrl }
//   | { ok: false, reason, message, enrolUrl? }
//
// Starts a Sabify face verification for the check-in session held in the
// `checkin_session` cookie (set by /scan after the code is accepted). The
// location is stored in `checkin_geo` so /api/face/return can run the geofence
// check after Sabify sends the student back.

import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { and, eq } from 'drizzle-orm';
import { getDbClient } from '$lib/server/db';
import { attendanceSession, faceVerification } from '$lib/server/db/schema';
import { requireAuth } from '$lib/server/guards';
import { startFaceVerification } from '$lib/server/sabifyFace';

/** Starts allowed per student per session, so the check can't be retried without limit. */
const MAX_FACE_STARTS = 5;

const MESSAGES = {
	not_enrolled: 'Face verification is not set up on your Sabify account yet.',
	needs_sign_in: 'Your Sabify sign-in needs refreshing. Sign in with Sabify again.',
	rate_limited: 'Too many tries. Wait a moment and try again.',
	unavailable: 'Face verification is unavailable right now. Try again shortly.'
} as const;

export const POST: RequestHandler = async (event) => {
	const student = await requireAuth(event);
	const { request, cookies, url } = event;

	const attendanceSessionId = cookies.get('checkin_session');
	if (!attendanceSessionId) throw error(400, 'Your check-in session expired. Please start over.');

	const body = await request.json().catch(() => null);
	const latitude = Number(body?.latitude);
	const longitude = Number(body?.longitude);
	if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
		throw error(400, 'Location is required to check in.');
	}

	const db = await getDbClient();

	const [session] = await db
		.select({ id: attendanceSession.id, isOpen: attendanceSession.isOpen })
		.from(attendanceSession)
		.where(eq(attendanceSession.id, attendanceSessionId))
		.limit(1);
	if (!session || !session.isOpen) throw error(409, 'This session is no longer open.');

	const previous = await db
		.select({ id: faceVerification.id })
		.from(faceVerification)
		.where(
			and(
				eq(faceVerification.userId, student.id),
				eq(faceVerification.attendanceSessionId, session.id)
			)
		);
	if (previous.length >= MAX_FACE_STARTS) {
		throw error(429, 'Too many verification attempts. Please ask your lecturer for help.');
	}

	const r = await startFaceVerification({
		userId: student.id,
		attendanceSessionId: session.id,
		origin: url.origin
	});

	if (!r.ok) {
		return json({
			ok: false,
			reason: r.reason,
			message: MESSAGES[r.reason],
			enrolUrl: r.reason === 'not_enrolled' ? (r.enrolUrl ?? null) : null
		});
	}

	cookies.set('checkin_geo', `${latitude},${longitude}`, {
		httpOnly: true,
		secure: true,
		sameSite: 'lax',
		path: '/',
		maxAge: 60 * 15
	});

	return json({ ok: true, verifyUrl: r.verifyUrl });
};