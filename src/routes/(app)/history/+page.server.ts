// src/routes/(app)/history/+page.server.ts
import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { cachedStudentHistory } from '$lib/server/cache/reads';

export const load: PageServerLoad = async ({ locals }) => {
    // Ensure user is authenticated
    if (!locals.user) {
        throw redirect(303, '/signin');
    }

    try {
        // Records + summary stats, cached per student for 60 s. Bumped whenever a check-in is
        // recorded or a lecturer changes a record's status. `date` is an ISO string.
        return await cachedStudentHistory(locals.user.id);
    } catch (err) {
        console.error('Failed to load student history:', err);
        return {
            records: [],
            stats: { totalClasses: 0, presentCount: 0, attendanceRate: 0 }
        };
    }
};