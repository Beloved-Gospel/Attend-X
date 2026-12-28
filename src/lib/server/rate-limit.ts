// src/lib/server/rate-limit.ts
import { getDbClient } from '$lib/server/db';
import { passwordResetTokens } from '$lib/server/db/schema';
import { eq, desc } from 'drizzle-orm';

export async function checkPasswordResetRateLimit(userId: string, cooldownSeconds = 60): Promise<{ limited: boolean; remainingSeconds: number }> {
    const db = await getDbClient();
    
    const [latestToken] = await db
        .select()
        .from(passwordResetTokens)
        .where(eq(passwordResetTokens.userId, userId))
        .orderBy(desc(passwordResetTokens.createdAt))
        .limit(1);

    if (!latestToken || !latestToken.createdAt) {
        return { limited: false, remainingSeconds: 0 };
    }

    const elapsedSeconds = Math.floor((Date.now() - new Date(latestToken.createdAt).getTime()) / 1000);
    
    if (elapsedSeconds < cooldownSeconds) {
        return { limited: true, remainingSeconds: cooldownSeconds - elapsedSeconds };
    }

    return { limited: false, remainingSeconds: 0 };
}