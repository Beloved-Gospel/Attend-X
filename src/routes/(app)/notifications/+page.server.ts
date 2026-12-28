// src/routes/(app)/notifications/+page.server.ts
import { redirect } from '@sveltejs/kit';
import type { PageServerLoad, Actions } from './$types';
import { getDbClient } from '$lib/server/db';
import { notification } from '$lib/server/db/schema';
import { eq, desc } from 'drizzle-orm';

export const load: PageServerLoad = async ({ locals }) => {
    if (!locals.user) {
        throw redirect(303, '/signin');
    }

    const userId = locals.user.id;
    const db = await getDbClient();

    try {
        const notifications = await db
            .select()
            .from(notification)
            .where(eq(notification.userId, userId))
            .orderBy(desc(notification.createdAt));

        return {
            notifications
        };
    } catch (err) {
        console.error('Failed to load notifications:', err);
        return {
            notifications: []
        };
    }
};

export const actions: Actions = {
    markAsRead: async ({ request, locals }) => {
        if (!locals.user) {
            return { success: false, message: 'Unauthorized' };
        }

        const formData = await request.formData();
        const notificationId = formData.get('id')?.toString();
        const db = await getDbClient();

        if (!notificationId) {
            return { success: false, message: 'Invalid notification ID' };
        }

        try {
            await db
                .update(notification)
                .set({ read: true })
                .where(eq(notification.id, notificationId));

            return { success: true };
        } catch (err) {
            console.error('Failed to update notification:', err);
            return { success: false, message: 'Database error' };
        }
    },

    markAllAsRead: async ({ locals }) => {
        if (!locals.user) {
            return { success: false, message: 'Unauthorized' };
        }

        const db = await getDbClient();

        try {
            await db
                .update(notification)
                .set({ read: true })
                .where(eq(notification.userId, locals.user.id));

            return { success: true };
        } catch (err) {
            console.error('Failed to update notifications:', err);
            return { success: false, message: 'Database error' };
        }
    },

    clearAll: async ({ locals }) => {
        if (!locals.user) {
            return { success: false, message: 'Unauthorized' };
        }

        const db = await getDbClient();

        try {
            await db
                .delete(notification)
                .where(eq(notification.userId, locals.user.id));

            return { success: true };
        } catch (err) {
            console.error('Failed to clear notifications:', err);
            return { success: false, message: 'Database error' };
        }
    }
};