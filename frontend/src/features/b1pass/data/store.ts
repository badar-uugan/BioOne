// B1Pass data. Everything lives on the server (backend/app/b1pass.py, tables in the `b1pass` schema): the catalogue, the passes people
// bought with their B1Pay wallet, and every gate entry. This module only fetches it and shares one cached copy between screens.
// Nothing here is seeded or invented in the browser; every dashboard number is computed from what the server returns.
import { useEffect, useState, useSyncExternalStore } from 'react'

export type Category = 'esports' | 'concert' | 'fitness' | 'sports' | 'cinema' | 'library'
export type Level = 'general' | 'vip' | 'membership'
export type Org = { id: string; name: string; manager: string; category: Category; image: string }
export type PassType = { id: string; name: string; level: Level; price: number; quantity: number; days?: number; sold?: number }
export type EventItem = {
  id: string; orgId: string; title: string; category: Category; kind: 'event' | 'membership'
  startsAt: number; endsAt: number; venue: string; blurb: string; types: PassType[]; image?: string
}
export type Pass = {
  id: string; holder: string; email: string; eventId: string; typeId: string; orgId: string
  paid: number; ref: string; boughtAt: number; validFrom: number; validUntil: number
  seat: string; cancelled?: boolean; usedAt?: number
}
export type Reason = 'unknown' | 'face' | 'no_pass' | 'used' | 'expired' | 'wrong_gate' | 'cancelled' | 'upcoming'
export type Entry = {
  id: string; at: number; eventId: string; orgId: string; passId?: string; gate: Level
  decision: 'granted' | 'denied'; reason?: Reason; latency: number; holder?: string | null; method?: 'palm' | 'face' | 'manual'
}
export type PassStatus = 'active' | 'used' | 'expired' | 'cancelled' | 'upcoming'

/** What a screen reads. `passes` are the signed-in person's own passes (or, for the organizer, the venue's); `ready` is false until the
    catalogue has loaded once. */
export type State = { ready: boolean; events: EventItem[]; passes: Pass[]; entries: Entry[] }

export const orgs: Org[] = [
  { id: 'org-arena', name: 'M bank arena', manager: 'Arena Manager', category: 'sports', image: '/b1pass/mbank-arena.jpg' },
  { id: 'org-sport', name: 'UG Sport', manager: 'Fitness Club Manager', category: 'fitness', image: '/b1pass/ug-sport.jpg' },
  { id: 'org-cinema', name: 'Өргөө кино театр', manager: 'Cinema Manager', category: 'cinema', image: '/b1pass/urgoo-cinema.jpg' },
  { id: 'org-festival', name: 'Playtime Festival', manager: 'Music Festival Organizer', category: 'concert', image: '/b1pass/playtime-festival.jpg' },
  { id: 'org-mesa', name: 'MESA E-sports', manager: 'Gaming Event Organizer', category: 'esports', image: '/b1pass/mesa-esports.jpg' },
  { id: 'org-library', name: 'МУИС-ийн номын сан', manager: 'Library Manager', category: 'library', image: '/b1pass/muis-library.jpg' },
]

async function getJson<T>(path: string): Promise<{ status: number; body: T | null }> {
  try {
    const res = await fetch(path, { credentials: 'same-origin' })
    return { status: res.status, body: res.ok ? await res.json() : null }
  } catch { return { status: 0, body: null } }
}

// ---- one shared copy of the catalogue and my own passes ----
let state: State = { ready: false, events: [], passes: [], entries: [] }
const listeners = new Set<() => void>()
const commit = (next: State) => { state = next; listeners.forEach(listener => listener()) }
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }

/** Fetch the catalogue and the signed-in person's passes again (after a purchase, and on a timer while a screen is open). */
export async function refreshPassState() {
  const [events, mine] = await Promise.all([
    getJson<{ events: EventItem[] }>('/api/b1pass/events'),
    getJson<{ passes: Pass[]; entries: Entry[] }>('/api/b1pass/me/passes'),
  ])
  commit({
    ready: state.ready || !!events.body,
    events: events.body?.events ?? state.events,
    passes: mine.status === 401 ? [] : mine.body?.passes ?? state.passes,
    entries: mine.status === 401 ? [] : mine.body?.entries ?? state.entries,
  })
}

let users = 0
let timer: ReturnType<typeof setInterval> | undefined
function retain() {
  users += 1
  if (users === 1) { void refreshPassState(); timer = setInterval(() => void refreshPassState(), 8000) }
  return () => { users -= 1; if (users === 0 && timer) { clearInterval(timer); timer = undefined } }
}
export function usePassState(): State {
  useEffect(retain, [])
  return useSyncExternalStore(subscribe, () => state)
}

/** The organizer's view of one venue: its passes (names masked by the server) and every gate entry. Signed-in accounts only. */
export function useOrganizerState(orgId: string, every = 6000): State & { reload: () => void; signedOut: boolean } {
  const catalogue = usePassState()
  const [data, setData] = useState<{ passes: Pass[]; entries: Entry[] }>({ passes: [], entries: [] })
  const [signedOut, setSignedOut] = useState(false)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let live = true
    const load = async () => {
      const res = await getJson<{ passes: Pass[]; entries: Entry[] }>(`/api/b1pass/organizer/${orgId}`)
      if (!live) return
      setSignedOut(res.status === 401)
      if (res.body) setData(res.body)
    }
    const first = setTimeout(() => void load(), 0)
    const timer = setInterval(() => void load(), every)
    return () => { live = false; clearTimeout(first); clearInterval(timer) }
  }, [orgId, every, tick])
  return { ready: catalogue.ready, events: catalogue.events, passes: data.passes, entries: data.entries, signedOut, reload: () => setTick(value => value + 1) }
}

// ---- reading ----
export const eventOf = (s: State, id: string) => s.events.find(event => event.id === id)
export const typeOf = (event: EventItem | undefined, id: string) => event?.types.find(type => type.id === id)
export const soldOf = (s: State, typeId: string) => s.events.flatMap(event => event.types).find(type => type.id === typeId)?.sold ?? 0
export const leftOf = (s: State, type: PassType) => Math.max(0, type.quantity - soldOf(s, type.id))

export function passStatus(pass: Pass, now = Date.now()): PassStatus {
  if (pass.cancelled) return 'cancelled'
  if (pass.usedAt) return 'used'
  if (now > pass.validUntil) return 'expired'
  if (now < pass.validFrom) return 'upcoming'
  return 'active'
}

// ---- the gate (the server does the search, the pass check and spends a one-time ticket in one transaction) ----
export type Gate = { eventId: string; gate: Level }
export type Verdict = { decision: 'granted' | 'denied'; reason?: Reason; pass?: Pass; entry: Entry }

// ---- organiser numbers (all computed from the data above) ----
export function orgStats(s: State, orgId: string) {
  const events = s.events.filter(event => event.orgId === orgId)
  const ids = new Set(events.map(event => event.id))
  const passes = s.passes.filter(pass => ids.has(pass.eventId) && !pass.cancelled)
  const entries = s.entries.filter(entry => entry.orgId === orgId)
  const granted = entries.filter(entry => entry.decision === 'granted')
  const checked = new Set(granted.map(entry => entry.passId)).size
  const now = Date.now()
  const memberships = passes.filter(pass => eventOf(s, pass.eventId)?.kind === 'membership' && passStatus(pass, now) === 'active').length
  const tickets = passes.filter(pass => eventOf(s, pass.eventId)?.kind === 'event')
  return {
    events: events.length, issued: passes.length, sold: tickets.length, revenue: passes.reduce((sum, pass) => sum + pass.paid, 0),
    checkedIn: checked, remaining: Math.max(0, passes.filter(pass => ['active', 'upcoming'].includes(passStatus(pass, now))).length - checked),
    memberships, successRate: entries.length ? Math.round((granted.length / entries.length) * 100) : null, entries,
  }
}
