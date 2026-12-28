// src/lib/server/attendance.ts
import { getDbClient } from '$lib/server/db';
import { attendanceSession } from '$lib/server/db/schema';
import { eq, and, gt } from 'drizzle-orm';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I ambiguity

function generateCode(length = 6): string {
	const bytes = new Uint8Array(length);
	crypto.getRandomValues(bytes);
	return Array.from(bytes, (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
}

/**
 * Creates a new open attendance session for a lecturer's class, generating
 * a unique check-in code. Retries on the rare chance of a collision with
 * another currently-open session's code (see the partial unique index).
 */
export async function createAttendanceSession(params: {
	institutionId: string;
	lecturerId: string;
	courseCode: string;
	courseTitle?: string;
	latitude: number;
	longitude: number;
	radiusMeters?: number;
	closesAt?: Date;
}) {
	const db = await getDbClient();

	for (let attempt = 0; attempt < 5; attempt++) {
		const code = generateCode();

		try {
			const [created] = await db
				.insert(attendanceSession)
				.values({
					institutionId: params.institutionId,
					lecturerId: params.lecturerId,
					courseCode: params.courseCode,
					courseTitle: params.courseTitle,
					code,
					latitude: params.latitude,
					longitude: params.longitude,
					radiusMeters: params.radiusMeters ?? 50,
					isOpen: true,
					closesAt: params.closesAt
				})
				.returning();

			return created;
		} catch (err: any) {
			// Unique violation on the open-code index — try a new code.
			if (err?.code === '23505') continue;
			throw err;
		}
	}

	throw new Error('Failed to generate a unique session code after multiple attempts.');
}

/**
 * Looks up a currently-open attendance session by its check-in code.
 * Returns null if no open session matches (invalid, already closed, or typo).
 */
export async function verifySessionCode(rawCode: string) {
	const db = await getDbClient();
	const code = rawCode.trim().toUpperCase();

	const [found] = await db
		.select()
		.from(attendanceSession)
		.where(
			and(
				eq(attendanceSession.code, code),
				eq(attendanceSession.isOpen, true)
			)
		)
		.limit(1);

	if (!found) return null;

	// Respect closesAt even if isOpen hasn't been flipped by a cron/cleanup job yet.
	if (found.closesAt && found.closesAt.getTime() < Date.now()) {
		return null;
	}

	return found;
}