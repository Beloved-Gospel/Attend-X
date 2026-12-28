// src/lib/server/session.ts
import { getDbClient } from '$lib/server/db';
import { session, user } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';
import { sha256 } from '@oslojs/crypto/sha2';
import { encodeBase32LowerCaseNoPadding, encodeHexLowerCase } from '@oslojs/encoding';
import type { RequestEvent } from '@sveltejs/kit';
import { decryptData } from '$lib/server/encryption';

const SESSION_COOKIE_NAME = 'attendx_session';
const SESSION_DURATION_MS = 1000 * 60 * 60 * 24 * 30; // 30 days
const SESSION_RENEW_THRESHOLD_MS = 1000 * 60 * 60 * 24 * 15; // renew if <15 days left

export type SessionValidationResult =
    | { session: typeof session.$inferSelect; user: PublicUser }
    | { session: null; user: null };

export type PublicUser = Omit<typeof user.$inferSelect, 'passwordHash'>;

/**
 * Generates a cryptographically random raw token to hand to the client.
 * Never store this value directly — only its hash.
 */
export function generateSessionToken(): string {
    const bytes = new Uint8Array(20);
    crypto.getRandomValues(bytes);
    return encodeBase32LowerCaseNoPadding(bytes);
}

function hashToken(token: string): string {
    return encodeHexLowerCase(sha256(new TextEncoder().encode(token)));
}

export async function createSession(token: string, userId: string, event?: RequestEvent) {
    const sessionId = hashToken(token);
    const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

    const db = await getDbClient();
    const [created] = await db
        .insert(session)
        .values({
            id: sessionId,
            userId,
            expiresAt,
            userAgent: event?.request.headers.get('user-agent') ?? null,
            ipAddress: event?.getClientAddress?.() ?? null
        })
        .returning();

    return created;
}

export async function validateSessionToken(token: string): Promise<SessionValidationResult> {
    const sessionId = hashToken(token);

    const db = await getDbClient();
    const result = await db
        .select({
            session,
            user
        })
        .from(session)
        .innerJoin(user, eq(session.userId, user.id))
        .where(eq(session.id, sessionId));

    if (result.length === 0) {
        return { session: null, user: null };
    }

    const { session: dbSession, user: dbUser } = result[0];

    // Expired: delete and return null
    if (Date.now() >= dbSession.expiresAt.getTime()) {
        await db.delete(session).where(eq(session.id, sessionId));
        return { session: null, user: null };
    }

    // Sliding expiration: renew if within threshold of expiring
    if (Date.now() >= dbSession.expiresAt.getTime() - SESSION_RENEW_THRESHOLD_MS) {
        const newExpiresAt = new Date(Date.now() + SESSION_DURATION_MS);
        await db.update(session).set({ expiresAt: newExpiresAt }).where(eq(session.id, sessionId));
        dbSession.expiresAt = newExpiresAt;
    }

const { passwordHash: _passwordHash, ...rawUser } = dbUser;

const publicUser = {
    ...rawUser,
    name: rawUser.name ? decryptData(rawUser.name) : null,
    surname: rawUser.surname ? decryptData(rawUser.surname) : null,
    firstname: rawUser.firstname ? decryptData(rawUser.firstname) : null,
    othername: rawUser.othername ? decryptData(rawUser.othername) : null,
    phone: rawUser.phone ? decryptData(rawUser.phone) : null,
    matric_number: rawUser.matricNumber ? decryptData(rawUser.matricNumber) : null,
    jamb_reg_no: rawUser.jambRegNo ? decryptData(rawUser.jambRegNo) : null,
    avatar: rawUser.avatar ? decryptData(rawUser.avatar) : null
};

    return { session: dbSession, user: publicUser };
}

export async function invalidateSession(sessionId: string): Promise<void> {
    const db = await getDbClient();
    await db.delete(session).where(eq(session.id, sessionId));
}

export async function invalidateAllUserSessions(userId: string): Promise<void> {
    const db = await getDbClient();
    await db.delete(session).where(eq(session.userId, userId));
}

export function setSessionTokenCookie(event: RequestEvent, token: string, expiresAt: Date): void {
    event.cookies.set(SESSION_COOKIE_NAME, token, {
        expires: expiresAt,
        path: '/',
        httpOnly: true,
        secure: !event.url.hostname.includes('localhost'),
        sameSite: 'lax'
    });
}

export function deleteSessionTokenCookie(event: RequestEvent): void {
    event.cookies.set(SESSION_COOKIE_NAME, '', {
        maxAge: 0,
        path: '/',
        httpOnly: true,
        secure: !event.url.hostname.includes('localhost'),
        sameSite: 'lax'
    });
}

export function getSessionTokenCookie(event: RequestEvent): string | undefined {
    return event.cookies.get(SESSION_COOKIE_NAME);
}