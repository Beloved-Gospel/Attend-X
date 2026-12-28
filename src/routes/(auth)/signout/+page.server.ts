// src/routes/signout/+page.server.ts
import { redirect } from '@sveltejs/kit';
import type { Actions } from './$types';
import { deleteSessionTokenCookie, getSessionTokenCookie } from '$lib/server/session';
import { getDbClient } from '$lib/server/db';
import { session } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';
import { sha256 } from '@oslojs/crypto/sha2';
import { encodeHexLowerCase } from '@oslojs/encoding';

export const actions: Actions = {
    default: async (event) => {
        try {
            const token = getSessionTokenCookie(event);
            
            if (token) {
                // Sessions are stored as SHA-256 hashes in the DB, 
                // so we must hash the raw token to find and delete it.
                const sessionId = encodeHexLowerCase(sha256(new TextEncoder().encode(token)));
                
                const db = await getDbClient();
                await db.delete(session).where(eq(session.id, sessionId));
            }
        } catch (err) {
            // Log internal errors without crashing the signout flow
            console.error('Non-fatal signout session deletion error:', err);
        } finally {
            // Always ensure the browser cookie is cleared
            deleteSessionTokenCookie(event);
        }

        // Redirect safely outside the try/catch block
        throw redirect(303, '/signin');
    }
};