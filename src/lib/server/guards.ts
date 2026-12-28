// src/lib/server/guards.ts
import { redirect, error } from '@sveltejs/kit';
import type { RequestEvent } from '@sveltejs/kit';
import { getDbClient } from '$lib/server/db';
import { user } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';
import { ADMIN_ROLES, STUDENT_ROLES } from '$lib/roles';

export interface AuthenticatedUser {
    id: string;
    institutionId: string | null; // null for owner / super_admin
    role: string;   
    email: string;
}

/**
 * Ensures a user session exists, otherwise redirects to /signin
 */
export async function requireAuth(event: RequestEvent): Promise<AuthenticatedUser> {
    const sessionUser = event.locals.user;
    if (!sessionUser) {
        throw redirect(303, '/signin');
    }

    const db = await getDbClient();
    const [dbUser] = await db
        .select({
            id: user.id,
            institutionId: user.institutionId,
            role: user.role,
            email: user.email
        })
        .from(user)
        .where(eq(user.id, sessionUser.id))
        .limit(1);

    if (!dbUser) {
        throw redirect(303, '/signin');
    }

    return dbUser;
}

/**
 * Ensures the authenticated user possesses one of the allowed roles
 */
export async function requireRole(event: RequestEvent, allowedRoles: string[]): Promise<AuthenticatedUser> {
    const currentUser = await requireAuth(event);

    if (!allowedRoles.includes(currentUser.role)) {
        throw error(403, 'Forbidden: You do not have permission to access this resource.');
    }

    return currentUser;
}

/**
 * Shorthand guards for specific portal zones
 */
export async function requireStudent(event: RequestEvent) {
    // Course reps and assistant course reps are students first, so they pass too.
    return requireRole(event, [...STUDENT_ROLES]);
}

export async function requireLecturer(event: RequestEvent) {
    return requireRole(event, ['lecturer']);
}

export async function requireAdmin(event: RequestEvent) {
    // institution_admin, plus owner / super_admin (same access).
    return requireRole(event, [...ADMIN_ROLES]);
}