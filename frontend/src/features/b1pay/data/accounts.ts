// B1Pay sign-in.
// Real accounts: POST /api/auth/login on the BioOne backend (Argon2 hash, httpOnly session cookie),
// for people who signed up at /register. Fictional demo accounts (below) sign in inside the browser
// so the demo also works without the backend. Their passwords are only SHA-256 hashed: demo data only.
import { useSyncExternalStore } from 'react'
import { sha256 } from '../../../shared/backend'

export type Service = 'b1pay' | 'b1id'
export type Account = { id: string; name: string; email: string; services: Service[] }
export type Session = { mode: 'api' | 'demo'; account: Account; token?: string }
type StoredAccount = Account & { passwordHash: string; createdAt: number }

const accountsKey = 'bioone.b1pay.accounts.demo.v1'
const sessionKey = 'bioone.b1pay.session.v1'
const listeners = new Set<() => void>()
const notify = () => listeners.forEach(fn => fn())

export const DEMO_PASSWORD = 'demo-pass-123'
async function seed(): Promise<StoredAccount[]> {
  const passwordHash = await sha256(DEMO_PASSWORD)
  return [
    { id: 'demo-bat', name: 'Бат Эрдэнэ', email: 'bat.demo@example.com', services: ['b1pay'], passwordHash, createdAt: 0 },
    { id: 'demo-saraa', name: 'Сараа Болд', email: 'saraa.demo@example.com', services: ['b1pay'], passwordHash, createdAt: 0 },
    { id: 'demo-temuulen', name: 'Тэмүүлэн Ганбат', email: 'temuulen.demo@example.com', services: ['b1pay'], passwordHash, createdAt: 0 },
  ]
}

let accounts: StoredAccount[] = []
const ready: Promise<void> = (async () => {
  try {
    const raw = localStorage.getItem(accountsKey)
    if (raw) { accounts = JSON.parse(raw); return }
  } catch { /* storage unavailable: memory only */ }
  accounts = await seed()
  try { localStorage.setItem(accountsKey, JSON.stringify(accounts)) } catch { /* memory only */ }
  notify()
})()

function loadSession(): Session | null {
  try {
    const raw = sessionStorage.getItem(sessionKey)
    return raw ? (JSON.parse(raw) as Session) : null
  } catch {
    return null
  }
}
let session = loadSession()

function setSession(next: Session | null) {
  session = next
  try {
    if (next) sessionStorage.setItem(sessionKey, JSON.stringify(next))
    else sessionStorage.removeItem(sessionKey)
  } catch { /* memory only */ }
  notify()
}

const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
export const useSession = () => useSyncExternalStore(subscribe, () => session)
export const useDemoAccounts = () => useSyncExternalStore(subscribe, () => accounts)
export const demoAccountsNow = () => accounts

const strip = ({ id, name, email, services }: StoredAccount): Account => ({ id, name, email, services })

type Result = { ok: true } | { ok: false; reason: string }

export async function signIn(loginRaw: string, password: string): Promise<Result> {
  const login = loginRaw.trim().toLowerCase()
  await ready
  const demo = accounts.find(a => a.email === login)
  if (demo) {
    // Same message for unknown account and wrong password (no account enumeration).
    if (demo.passwordHash !== await sha256(password)) return { ok: false, reason: 'bad_credentials' }
    setSession({ mode: 'demo', account: strip(demo) })
    return { ok: true }
  }
  let response: Response
  try {
    response = await fetch('/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
      body: JSON.stringify({ login, password }),
    })
  } catch {
    return { ok: false, reason: 'network' }
  }
  if (response.status === 401 || response.status === 422) return { ok: false, reason: 'bad_credentials' }
  if (response.status === 429) return { ok: false, reason: 'too_many_requests' }
  if (!response.ok) return { ok: false, reason: 'network' }
  setSession({ mode: 'api', account: fromApi(await response.json()) })
  return { ok: true }
}

type ApiAccount = { id: string; full_name: string; email: string; services: string[] }
const fromApi = (me: ApiAccount): Account => ({
  id: me.id, name: me.full_name, email: me.email,
  services: me.services.filter((s): s is Service => s === 'b1pay' || s === 'b1id'),
})

export async function signOut() {
  const current = session
  setSession(null)
  if (current?.mode === 'api') await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {})
}

// A stored backend session may have expired or been revoked: check once per page load.
if (session?.mode === 'api') {
  void fetch('/api/auth/me', { credentials: 'same-origin' }).then(async r => {
    if (r.status === 401) setSession(null)
    else if (r.ok) setSession({ mode: 'api', account: fromApi(await r.json()) })
  }).catch(() => { /* offline: keep the cached session until the next request */ })
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', event => {
    if (event.key === accountsKey && event.newValue) { accounts = JSON.parse(event.newValue); notify() }
  })
}
