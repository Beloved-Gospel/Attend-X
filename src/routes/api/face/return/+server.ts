// src/routes/api/face/return/+server.ts
//
// Where Sabify sends the browser after the hosted face capture
// (SABIFY_FACE_RETURN_URI = <origin>/api/face/return).
//
// GET ?state=<nonce>
//   1. collect the outcome from Sabify server to server (idempotent);
//   2. on MATCH, run the geofence check and write the attendance record;
//   3. land the student back on /scan/verify-face?face=<result>.
//
// Results (lower-case): match, no_match, liveness_failed, not_enrolled,
// rate_limited, error, expired, needs_sign_in, pending — straight from Sabify —
// plus out_of_range and location_required, added here for the geofence.
//
// Cookies read here (both set with path '/' so they reach /api/face/*):
//   checkin_session  attendance session id, set by /scan after the code check
//   checkin_geo      "lat,lng" captured before the redirect to Sabify

import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { eq } from 'drizzle-orm';
import { getDbClient } from '$lib/server/db';
import { attendanceSession, attendanceRecord } from '$lib/server/db/schema';
import { finishFaceVerification } from '$lib/server/sabifyFace.js';
import { bumpUserApi } from '$lib/server/cache/api-cache';

function distanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
	const R = 6371000;
	const toRad = (deg: number) => (deg * Math.PI) / 180;
	const dLat = toRad(lat2 - lat1);
	const dLon = toRad(lon2 - lon1);
	const a =
		Math.sin(dLat / 2) ** 2 +
		Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
	return 2 * R * Math.asin(Math.sqrt(a));
}

function parseGeo(raw: string | undefined): { lat: number; lng: number } | null {
	if (!raw) return null;
	const [lat, lng] = raw.split(',').map(Number);
	return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

export const GET: RequestHandler = async ({ url, locals, cookies }) => {
	const user = locals.user;
	if (!user) throw redirect(303, '/signin');

	const nonce = url.searchParams.get('state');
	const checkinSessionId = cookies.get('checkin_session');
	if (!nonce || !checkinSessionId) throw redirect(303, '/scan');

	const outcome = await finishFaceVerification(nonce, user.id);
	// Unknown nonce, or one that belongs to somebody else: nothing to show.
	if (!outcome) throw redirect(303, '/scan');

	// The verification must be for the session this student entered the code for.
	if (outcome.sessionId !== checkinSessionId) throw redirect(303, '/scan');

	const status = outcome.status.toLowerCase();
	if (status !== 'match') {
		throw redirect(303, `/scan/verify-face?face=${encodeURIComponent(status)}`);
	}

	// ── MATCH: geofence, then record attendance ──────────────────────────────
	const db = await getDbClient();
	const [session] = await db
		.select()
		.from(attendanceSession)
		.where(eq(attendanceSession.id, checkinSessionId))
		.limit(1);

	if (!session || !session.isOpen) throw redirect(303, '/scan');

	const geo = parseGeo(cookies.get('checkin_geo'));
	if (!geo) throw redirect(303, '/scan/verify-face?face=location_required');

	const distance = distanceMeters(geo.lat, geo.lng, session.latitude, session.longitude);
	if (distance > session.radiusMeters) {
		throw redirect(303, '/scan/verify-face?face=out_of_range');
	}

	await db
		.insert(attendanceRecord)
		.values({
			attendanceSessionId: session.id,
			studentId: user.id,
			status: 'present',
			latitude: geo.lat,
			longitude: geo.lng,
			distanceMeters: distance,
			faceVerified: true
		})
		.onConflictDoNothing();

	// The record is committed: drop the student's cached history / stats.
	await bumpUserApi(user.id, 'attendance');

	cookies.delete('checkin_session', { path: '/' });
	cookies.delete('checkin_geo', { path: '/' });

	throw redirect(303, '/scan/verify-face?face=match');
};