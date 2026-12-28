// src/lib/cache/wrappers/cache-wrapper.ts
// Cache-aside helper: read from cache, fall through to the source on a
// miss — or if the cache itself is unreachable. Caching must never be a
// hard dependency for a request to succeed, so read/write failures are
// swallowed (fail open) by default.

import { cacheGet, cacheSet, cacheDel } from '$lib/server/cache/client.js'

export interface WithCacheOptions<T = unknown> {
  ttlSeconds: number
  /** If false, a cache read/write failure is re-thrown instead of swallowed. Default true. */
  failOpen?: boolean
  /**
   * Custom (de)serialisation. Defaults to JSON, which silently turns Dates into
   * strings on a cache hit. Pass devalue's stringify/parse (the same format
   * SvelteKit uses for load() data) to get the exact same shape on hit and miss.
   */
  serialize?: (value: unknown) => string
  deserialize?: (raw: string) => unknown
  /** Return false to skip caching a particular result (e.g. never cache `allowed: false`). */
  shouldCache?: (value: T) => boolean
  /** Skip caching when the serialised value is longer than this many characters. */
  maxBytes?: number
}

// ── Dev-only logging ─────────────────────────────────────────────────────────
// Logs only when NODE_ENV is not "production", so Vercel stays quiet.
// console.error calls elsewhere in this file are NOT gated and log everywhere.
const isDev = process.env.NODE_ENV !== 'production'

type CacheEvent =
  | 'HIT'
  | 'MISS'
  | 'JOIN'
  | 'STORED'
  | 'SKIP'
  | 'SKIP (null)'
  | 'SKIP (stale)'
  | 'SKIP (too large)'
  | 'INVALIDATE'

const cacheLog = (event: CacheEvent, key: string, extra?: string) => {
  if (!isDev) return
  console.log(`[cache] ${event.padEnd(16)} ${key}${extra ? ` ${extra}` : ''}`)
}

// ── Request coalescing (single-flight) ───────────────────────────────────────
// If many requests miss the same key at the same moment, only the first runs
// the loader; the rest wait for its result. This stops a burst of users (or a
// cold start) from sending N identical queries to the database.
// `stale` is set by invalidateCache(): a load that was already running when
// the key was invalidated may have read pre-write data, so it must not be
// written to the cache.
interface InFlight {
  promise: Promise<unknown>
  stale: boolean
}
const inflight = new Map<string, InFlight>()

export async function withCache<T>(
  key: string,
  fn: () => Promise<T>,
  options: WithCacheOptions<T>,
): Promise<T> {
  const {
    ttlSeconds,
    failOpen = true,
    serialize = JSON.stringify,
    deserialize = JSON.parse,
    shouldCache,
    maxBytes,
  } = options

  try {
    const cached = await cacheGet<string>(key)
    if (cached !== null) {
      cacheLog('HIT', key)
      return deserialize(cached) as T
    }
  } catch (error) {
    if (!failOpen) throw error
    console.error(`[cache-wrapper] read failed for "${key}", falling through:`, error)
  }

  // Someone is already loading this key — wait for them instead of querying again.
  const existing = inflight.get(key)
  if (existing) {
    cacheLog('JOIN', key)
    return existing.promise as Promise<T>
  }

  cacheLog('MISS', key)
  const startedAt = Date.now()
  const entry = { stale: false } as InFlight
  entry.promise = (async () => {
    const value = await fn()
    const loadMs = Date.now() - startedAt

    // Never cache "not found": a row created later (signup, admin import) would
    // stay invisible until the TTL ran out, because nothing invalidates a key
    // for a row that didn't exist.
    if (value === null || value === undefined) {
      cacheLog('SKIP (null)', key, `(loaded in ${loadMs}ms)`)
      return value
    }

    // Invalidated while we were loading: the value may be pre-write, so don't store it.
    if (entry.stale) {
      cacheLog('SKIP (stale)', key, `(loaded in ${loadMs}ms)`)
      return value
    }

    if (shouldCache && !shouldCache(value)) {
      cacheLog('SKIP', key, `(loaded in ${loadMs}ms)`)
      return value
    }

    try {
      const raw = serialize(value)
      if (maxBytes !== undefined && raw.length > maxBytes) {
        cacheLog('SKIP (too large)', key, `(${raw.length} > ${maxBytes})`)
        return value
      }
      await cacheSet(key, raw, ttlSeconds)
      cacheLog('STORED', key, `(loaded in ${loadMs}ms, ${raw.length} chars, ttl ${ttlSeconds}s)`)
    } catch (error) {
      if (!failOpen) throw error
      console.error(`[cache-wrapper] write failed for "${key}":`, error)
    }
    return value
  })()

  inflight.set(key, entry)
  try {
    return (await entry.promise) as T
  } finally {
    if (inflight.get(key) === entry) inflight.delete(key)
  }
}

/**
 * Invalidate a single cache key — call this from the write path whenever
 * you mutate something withCache() might have cached. Prefer explicit
 * key invalidation like this over prefix/pattern-based clearing (Upstash
 * supports SCAN, but it's expensive to run often).
 */
export async function invalidateCache(key: string): Promise<void> {
  // Stop new requests joining a load that started before this write, and
  // stop that load from caching its (possibly stale) result.
  const pending = inflight.get(key)
  if (pending) {
    pending.stale = true
    inflight.delete(key)
  }
  try {
    await cacheDel(key)
    cacheLog('INVALIDATE', key)
  } catch (error) {
    console.error(`[cache-wrapper] invalidate failed for "${key}":`, error)
  }
}