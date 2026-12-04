// B1ID sign-in. Every account is a real BioOne account (POST /api/auth/login, httpOnly cookie).
// Registration decides the role: teachers create classes, students join them.
import { useSyncExternalStore } from 'react'
import type { Modality } from './types'

export type Role = 'teacher' | 'student'
export type B1idSession = {
  role: Role
  name: string
  email: string
  userId: string
  studentId?: string
  enrolled: Modality[]
  b1idActive: boolean // the account joined B1ID (core.user_services)
}

const sessionKey = 'bioone.b1id.session.v3'
const listeners = new Set<() => void>()

function loadSession(): B1idSession | null {
  try {
    const raw = sessionStorage.getItem(sessionKey)
    return raw ? (JSON.parse(raw) as B1idSession) : null
  } catch {
    return null
  }
}
let session = loadSession()

function setSession(next: B1idSession | null) {
  session = next
  try {
    if (next) sessionStorage.setItem(sessionKey, JSON.stringify(next))
    else sessionStorage.removeItem(sessionKey)
  } catch { /* memory only */ }
  listeners.forEach(listener => listener())
}

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
export const useB1idSession = () => useSyncExternalStore(subscribe, () => session)

type ApiAccount = {
  id: string; full_name: string; email: string; username: string; services: string[]
  palm_enrolled: boolean; face_enrolled?: boolean; b1id_role: Role | null; b1id_student_id: string | null
}

/** null when the account never registered for B1ID (for example Pay-only). */
function fromApi(me: ApiAccount): B1idSession | null {
  if (!me.b1id_role) return null
  const enrolled: Modality[] = [...(me.palm_enrolled ? ['palm' as const] : []), ...(me.face_enrolled ? ['face' as const] : [])]
  return {
    role: me.b1id_role, name: me.full_name, email: me.email, userId: me.id,
    studentId: me.b1id_student_id ?? undefined, enrolled, b1idActive: me.services.includes('b1id'),
  }
}

type Result = { ok: true } | { ok: false; reason: string }

export async function signIn(loginRaw: string, password: string): Promise<Result> {
  const login = loginRaw.trim().toLowerCase()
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
  const next = fromApi(await response.json())
  if (!next) {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {})
    return { ok: false, reason: 'no_b1id' }
  }
  setSession(next)
  return { ok: true }
}

/** Permanently deletes the signed-in account (DELETE /api/auth/account) and clears the session. */
export async function deleteAccount(): Promise<Result> {
  if (!session) return { ok: false, reason: 'network' }
  let response: Response
  try {
    response = await fetch('/api/auth/account', { method: 'DELETE', credentials: 'same-origin' })
  } catch {
    return { ok: false, reason: 'network' }
  }
  if (!response.ok && response.status !== 401) return { ok: false, reason: response.status === 404 || response.status === 405 ? 'unsupported' : 'network' }
  setSession(null)
  return { ok: true }
}

export async function signOut() {
  setSession(null)
  await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {})
}

/** Re-reads the backend account (enrollment flags, services). Call after palm/face enrollment. */
export async function refreshB1idSession() {
  if (!session) return
  try {
    const response = await fetch('/api/auth/me', { credentials: 'same-origin' })
    if (response.status === 401) setSession(null)
    else if (response.ok) setSession(fromApi(await response.json()))
  } catch { /* offline: keep the cached session */ }
}

// A stored backend session may have expired or been revoked: check once per page load.
void refreshB1idSession()
