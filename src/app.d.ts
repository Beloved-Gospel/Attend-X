// app.d.ts

import type { PublicUser } from '$lib/server/session';
import type { session as sessionTable } from '$lib/server/db/schema';

declare global {
    namespace App {
        interface Locals {
            user: PublicUser | null;
            session: typeof sessionTable.$inferSelect | null;
            role:
                | 'owner'
                | 'super_admin'
                | 'institution_admin'
                | 'lecturer'
                | 'student'
                | 'course_rep'
                | 'assistant_course_rep'
                | null;
        }
    }
}

export {};