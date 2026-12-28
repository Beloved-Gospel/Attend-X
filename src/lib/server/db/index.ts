// src/lib/server/db/index.ts
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { env } from '$env/dynamic/private';
import * as schema from './schema';

let cachedDb: NodePgDatabase<typeof schema> | null = null;
let cachedPool: Pool | null = null;

export async function getDbClient(): Promise<NodePgDatabase<typeof schema>> {
    if (cachedDb) {
        return cachedDb;
    }

    if (!env.DATABASE_URL) {
        throw new Error('DATABASE_URL is not set in environment variables');
    }

    if (!cachedPool) {	
        cachedPool = new Pool({
            connectionString: env.DATABASE_URL
        });
    }

    cachedDb = drizzle(cachedPool, { schema });
    return cachedDb;
}

// Optional: Keep a direct export for backward compatibility if needed, 
// or migrate your queries to use await getDbClient()
export const db = new Proxy({} as NodePgDatabase<typeof schema>, {
    get(_target, prop) {
        void _target;
        void prop;
        throw new Error('Please use await getDbClient() instead of direct db import for the singleton connection pattern.');
    }
});