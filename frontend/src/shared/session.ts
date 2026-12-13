// One BioOne login for every product. The backend already keeps a single httpOnly session cookie (core.sessions);
// this module is the only place that talks to /api/auth/login, /me and /logout, and it tells each product's own
// store (B1Pay wallet, B1Attend student) when the account signed in or out, so signing in once opens both.
export type ApiMe = {
  id: string; full_name: string; email: string | null; username: string; role?: string; avatar?: string | null
  services: string[]; palm_enrolled: boolean; face_enrolled?: boolean
  student?: { university: string; student_id: string; program: string } | null
}

export type LoginResult = { ok: true; me: ApiMe } | { ok: false; reason: 'bad_credentials' | 'too_many_requests' | 'network' }

type Listener = (me: ApiMe | null) => void
const listeners = new Set<Listener>()

/** Each product store subscribes once. `me` is the server account, or null after sign-out / an expired session. */
export function onAccountChange(listener: Listener) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
const emit = (me: ApiMe | null) => listeners.forEach(listener => listener(me))

export async function apiLogin(loginRaw: string, password: string): Promise<LoginResult> {
  let response: Response
  try {
    response = await fetch('/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
      body: JSON.stringify({ login: loginRaw.trim().toLowerCase(), password }),
    })
  } catch {
    return { ok: false, reason: 'network' }
  }
  if (response.status === 401 || response.status === 422) return { ok: false, reason: 'bad_credentials' }
  if (response.status === 429) return { ok: false, reason: 'too_many_requests' }
  if (!response.ok) return { ok: false, reason: 'network' }
  const me = (await response.json()) as ApiMe
  emit(me)
  return { ok: true, me }
}

/** Re-reads the account behind the cookie and notifies the stores. Offline keeps whatever they already have. */
export async function refreshAccount(): Promise<ApiMe | null | undefined> {
  try {
    const response = await fetch('/api/auth/me', { credentials: 'same-origin' })
    if (response.status === 401) { emit(null); return null }
    if (!response.ok) return undefined
    const me = (await response.json()) as ApiMe
    emit(me)
    return me
  } catch {
    return undefined
  }
}

export async function apiLogout() {
  emit(null)
  await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {})
}

/** Only same-site product paths are valid return destinations (no open redirect). */
const allowedNext = /^\/(b1pay|b1attend|b1pass|b1care)(\/[A-Za-z0-9\-_/]*)?$|^\/profile$/
export function safeNext(value: string | null | undefined): string | null {
  return value && allowedNext.test(value) ? value : null
}
