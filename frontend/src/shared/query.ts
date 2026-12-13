// One in-memory cache for everything read from the API, shared by every route (stale-while-revalidate).
// A route that was open a moment ago shows its data at once and refreshes it in the background; two components
// asking for the same key share one request. The cache is emptied whenever the signed-in account changes.
import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { onAccountChange } from './session'

type Entry = { data?: unknown; error?: unknown; at: number; inflight?: Promise<void> }
const entries = new Map<string, Entry>()
const listeners = new Map<string, Set<() => void>>()
let version = 0

const notify = (key: string) => { version += 1; listeners.get(key)?.forEach(listener => listener()) }
const subscribeTo = (key: string) => (listener: () => void) => {
  if (!listeners.has(key)) listeners.set(key, new Set())
  listeners.get(key)!.add(listener)
  return () => { listeners.get(key)?.delete(listener) }
}

let lastAccount: string | null | undefined
onAccountChange(me => {
  const id = me?.id ?? null
  if (lastAccount !== undefined && id !== lastAccount) clearQueries()
  lastAccount = id
})

export function clearQueries() {
  const keys = [...entries.keys()]
  entries.clear()
  keys.forEach(notify)
}

/** Drop cached data whose key starts with `prefix`; mounted readers fetch it again. */
export function invalidateQueries(prefix: string) {
  for (const [key, entry] of entries) if (key.startsWith(prefix)) { entry.at = 0; notify(key) }
}

export function fetchQuery<T>(key: string, fetcher: () => Promise<T>): Promise<void> {
  const entry = entries.get(key) ?? { at: 0 }
  entries.set(key, entry)
  if (entry.inflight) return entry.inflight
  entry.inflight = fetcher().then(
    data => { entry.data = data; entry.error = undefined; entry.at = Date.now() },
    error => { entry.error = error; entry.at = Date.now() },
  ).finally(() => { entry.inflight = undefined; notify(key) })
  return entry.inflight
}

/** Put a value in the cache without a request (after a save that returned the new state). */
export function setQueryData<T>(key: string, data: T) {
  entries.set(key, { data, at: Date.now() })
  notify(key)
}

/** The cached value now, if any, without subscribing or fetching. */
export function peekQuery<T>(key: string): T | undefined { return entries.get(key)?.data as T | undefined }

export type Query<T> = { data: T | undefined; error: unknown; loading: boolean; refetch: () => Promise<void> }

/**
 * `key` null = idle. Cached data is returned at once; it is fetched again when older than `staleMs` (default 20 s)
 * and, with `every`, on a timer while something shows it. Keep data and error apart: after a failed refresh the old
 * data stays on screen.
 */
export function useQuery<T>(key: string | null, fetcher: () => Promise<T>, options: { staleMs?: number; every?: number } = {}): Query<T> {
  const { staleMs = 20_000, every = 0 } = options
  useSyncExternalStore(key ? subscribeTo(key) : () => () => {}, () => version)
  const entry = key ? entries.get(key) : undefined
  const refetch = useCallback(() => (key ? fetchQuery(key, fetcher) : Promise.resolve()),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key names the request; a new closure must not refetch
    [key])
  useEffect(() => {
    if (!key) return
    const current = entries.get(key)
    if (!current || Date.now() - current.at > staleMs) void refetch()
    if (!every) return
    const timer = setInterval(() => void refetch(), every)
    return () => clearInterval(timer)
  }, [key, staleMs, every, refetch])
  return { data: entry?.data as T | undefined, error: entry?.error, loading: !!key && !entry?.at, refetch }
}
