// src/lib/server/cache/api-cache.ts (AttendX)
//
// Versioned response cache for AttendX pages, read from AttendX's database and from Sabify.
//
// WHY VERSION STAMPS: the cache has no prefix/pattern delete, and one student can have several
// cached variants per domain (see `parts`). Instead of tracking every key, each key embeds a
// "stamp". Writing data calls bump…() which replaces the stamp; every old key becomes unreachable
// at once and ages out via TTL / LRU. Works identically on the in-memory client and on Upstash.
//
//   user stamp        api:ver:user:<domain>:<userId>   – one student's data
//   university stamp  api:ver:uni:<universityId>       – anything that affects a whole university
//
// RULE: call bump…() AFTER the database write has committed.
//
// SERVER-ONLY.

import { cacheGet, cacheSet } from '$lib/server/cache/client.js'
import { TTL, cacheKeys } from './keys.js'
import { withCache, type WithCacheOptions } from './wrappers/cache-wrapper.js'

export type UserApiDomain =
  | 'profile' //    the Sabify /me copy (name, level, department, ...)
  | 'academics' //  the student's registered courses
  | 'timetable' //  lecture slots + enrollments + per-enrollment lecture counts
  | 'attendance' // attendance history + summary stats
  | 'face' //       face-enrolled flag (past results + Sabify status)
  | 'catalog' //    the Sabify registrations + timetable catalogue

/**
 * TTLs are the safety net; explicit bump…() calls are what make data fresh.
 * Anything that can change without a per-user write (a lecturer opening a session) is covered
 * by a short TTL.
 */
export const API_TTL = {
  PROFILE: TTL.MEDIUM,
  FACE_STATUS: TTL.SHORT,
  ACADEMICS: TTL.MEDIUM,
  TIMETABLE: TTL.MEDIUM,
  ATTENDANCE: TTL.SHORT,
  /** Sabify's catalogue only changes when the student registers there; a refresh is bumped explicitly. */
  CATALOG: 2 * 60,
} as const

const newStamp = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`

// Concurrent first readers of the same stamp share ONE freshly minted value. Without this each
// would mint its own, their keys would differ, and single-flight in withCache() would not kick in.
const minting = new Map<string, Promise<string>>()

async function readStamp(key: string): Promise<string> {
  try {
    const existing = await cacheGet<string>(key)
    if (existing) return existing
    // No stamp yet, or the in-memory LRU evicted it. Mint a new one rather than falling back to a
    // constant: after an eviction a constant would match entries written before the last bump
    // and bring stale data back to life.
    let pending = minting.get(key)
    if (!pending) {
      pending = (async () => {
        const fresh = newStamp()
        await cacheSet(key, fresh, TTL.MONTH)
        return fresh
      })()
      minting.set(key, pending)
      const clear = () => void minting.delete(key)
      pending.then(clear, clear)
    }
    return await pending
  } catch {
    return '0'
  }
}

async function writeStamp(key: string): Promise<void> {
  try {
    // TTL > the longest entry TTL, so an expired stamp can never revive a live entry.
    await cacheSet(key, newStamp(), TTL.MONTH)
  } catch (error) {
    console.error(`[api-cache] bump failed for "${key}":`, error)
  }
}

/** Options every cache helper passes straight through to withCache(). */
type SharedOptions<T> = Pick<WithCacheOptions<T>, 'maxBytes' | 'shouldCache' | 'serialize' | 'deserialize'>

const passthrough = <T>(o: SharedOptions<T>) => ({
  maxBytes: o.maxBytes,
  shouldCache: o.shouldCache,
  serialize: o.serialize,
  deserialize: o.deserialize,
})

// ── Per-student cache ─────────────────────────────────────────────────────────

export async function userApiCache<T>(
  opts: {
    userId: string
    domain: UserApiDomain
    /** Distinguishes variants of the same domain (e.g. "courses", "progress"). Keep it low-cardinality. */
    parts?: string
    /** Pass to also tie the entry to the university stamp. */
    universityId?: string | null
    /**
     * Same, for a person who spans several universities. Every listed university's stamp is
     * embedded, so a bumpUniversityApi() on any of them invalidates the entry. Combined with
     * `universityId` if both are given.
     */
    universityIds?: string[]
    ttlSeconds: number
    load: () => Promise<T>
  } & SharedOptions<T>,
): Promise<T> {
  const uniIds = [...new Set([...(opts.universityIds ?? []), ...(opts.universityId ? [opts.universityId] : [])])].sort()
  const [userStamp, uniStamps] = await Promise.all([
    readStamp(cacheKeys.apiUserVersion(opts.userId, opts.domain)),
    Promise.all(uniIds.map((id) => readStamp(cacheKeys.apiUniversityVersion(id)))),
  ])
  const uniStamp = uniStamps.length > 0 ? uniStamps.join('+') : '-'
  const key = cacheKeys.apiUser(opts.userId, opts.domain, `${userStamp}.${uniStamp}`, opts.parts ?? '')
  return withCache(key, opts.load, { ttlSeconds: opts.ttlSeconds, ...passthrough(opts) })
}

/** Call after a write that changes this student's data in `domains`. */
export async function bumpUserApi(userId: string, ...domains: UserApiDomain[]): Promise<void> {
  await Promise.all(domains.map((d) => writeStamp(cacheKeys.apiUserVersion(userId, d))))
}

/** Fan-out version, e.g. a course's lecture slots change → every enrolled student. */
export async function bumpUsersApi(userIds: string[], ...domains: UserApiDomain[]): Promise<void> {
  await Promise.all(userIds.map((id) => bumpUserApi(id, ...domains)))
}

/**
 * Call when something changes for a whole university (e.g. Sabify's active session switches).
 * Invalidates every entry that embeds that university's stamp via `universityId(s)`.
 */
export async function bumpUniversityApi(universityId: string): Promise<void> {
  await writeStamp(cacheKeys.apiUniversityVersion(universityId))
}

// ── Shared cache (one entry for everybody in a scope) ─────────────────────────
//
// For data that is the same for every viewer in a scope: platform and institution dashboards,
// admin lists, the venue list. `scope` is `platform`, `uni:<sabifyUniversityId>` or a feature
// name such as `venues`.
//
// SECURITY: build `scope` and `parts` from the server-side session, never from raw request
// input. Anything user-controlled that goes into `parts` (page number, filter) must be bounded
// by the caller, or an attacker can fill the cache with junk keys.
// Pass `shouldCache` to skip entries that must not be stored (an error state, a partial result).

export async function sharedApiCache<T>(
  opts: {
    scope: string
    /** Which view of the scope, e.g. "dashboard" or "users". */
    name: string
    /** Variants of the view (filters, page). Keep it low-cardinality. */
    parts?: string
    ttlSeconds: number
    load: () => Promise<T>
  } & SharedOptions<T>,
): Promise<T> {
  const stamp = await readStamp(cacheKeys.apiScopeVersion(opts.scope))
  const key = cacheKeys.apiShared(opts.scope, stamp, opts.name, opts.parts ?? '')
  return withCache(key, opts.load, { ttlSeconds: opts.ttlSeconds, ...passthrough(opts) })
}

/** Call AFTER a write that changes what every viewer of `scope` sees (e.g. a venue was saved). */
export async function bumpScopeApi(scope: string): Promise<void> {
  await writeStamp(cacheKeys.apiScopeVersion(scope))
}