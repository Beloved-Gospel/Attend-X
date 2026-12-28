// src/lib/server/otp.ts
import { getDbClient } from '$lib/server/db';
import { passwordResetTokens } from '$lib/server/db/schema';
import { eq, and, gt } from 'drizzle-orm';

export async function createPasswordResetToken(userId: string): Promise<string> {
    const db = await getDbClient();

    // Invalidate any existing unused tokens for this user
    await db.delete(passwordResetTokens).where(eq(passwordResetTokens.userId, userId));

    // Generate a secure 6-digit numeric code (000000–999999)
    const bytes = new Uint8Array(6);
    crypto.getRandomValues(bytes);
    const token = Array.from(bytes, (b) => b % 10).join('');

    // Set expiration to 15 minutes from now
    const expiresAt = new Date(Date.now() + 1000 * 60 * 15);

    console.log('[OTP DEBUG] Generated Token for DB:', token);

    await db.insert(passwordResetTokens).values({
        id: crypto.randomUUID(),
        userId,
        token,
        expiresAt,
        createdAt: new Date()
    });

    return token;
}

export async function verifyPasswordResetToken(rawToken: string): Promise<string | null> {
    const db = await getDbClient();
    const normalizedInput = rawToken?.trim() ?? '';

    console.log('[OTP DEBUG] Raw User Input:', rawToken);
    console.log('[OTP DEBUG] Normalized User Input:', normalizedInput);

    const allActiveTokens = await db
        .select()
        .from(passwordResetTokens)
        .where(gt(passwordResetTokens.expiresAt, new Date()));

    console.log('[OTP DEBUG] All Active Tokens in DB:', allActiveTokens.map(t => ({ userId: t.userId, token: t.token, expiresAt: t.expiresAt })));

    const [tokenRecord] = await db
        .select()
        .from(passwordResetTokens)
        .where(
            and(
                eq(passwordResetTokens.token, normalizedInput),
                gt(passwordResetTokens.expiresAt, new Date())
            )
        )
        .limit(1);

    if (!tokenRecord) {
        console.log('[OTP DEBUG] Verification Failed: No matching unexpired token found for input:', normalizedInput);
        return null;
    }

    console.log('[OTP DEBUG] Verification Success! Matched User ID:', tokenRecord.userId);
    return tokenRecord.userId;
}

export async function consumePasswordResetToken(rawToken: string): Promise<void> {
    const db = await getDbClient();
    const token = rawToken.trim();
    console.log('[OTP DEBUG] Consuming/Deleting Token:', token);
    await db.delete(passwordResetTokens).where(eq(passwordResetTokens.token, token));
}