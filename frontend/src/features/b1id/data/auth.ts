// B1ID sign-in. The account decides the role: there is no role picker.
// - Fictional demo accounts (below) sign in inside the browser, so the demo works without the backend.
// - Real BioOne accounts (made at /register) sign in through POST /api/auth/login (httpOnly cookie).
//   The backend has no instructor role yet, so real accounts are students unless their email or
//   username is listed in VITE_B1ID_TEACHERS (comma separated). GUESS until a b1id role table exists.
import { useSyncExternalStore } from 'react'
import { readServiceProfiles } from '../../account/serviceProfiles'
import type { Modality } from './mock'
import { linkAccount, removeAccountData } from './store'

export type Role = 'teacher' | 'student'
export type B1idSession = {
  mode: 'demo' | 'api'
  role: Role
  name: string
  email: string
  teacherId?: string // demo teacher id (T-01 …) whose classes are shown
  studentId?: string // roster id (e.g. 23B1NUM1047 … or a linked real account)
  userId?: string // backend user id, real accounts only
  enrolled: Modality[]
  b1idActive: boolean // the account joined B1ID (backend user_services), or a demo account
}

export const DEMO_PASSWORD = 'demo-pass-123'

type DemoAccount = { email: string; role: Role; name: string; teacherId?: string; studentId?: string; enrolled: Modality[] }
export const demoAccounts: DemoAccount[] = [
  { email: 'oyunchimeg.teacher@example.com', role: 'teacher', name: 'Д. Оюунчимэг', teacherId: 'T-01', enrolled: [] },
  { email: 'ganbat.teacher@example.com', role: 'teacher', name: 'Б. Ганбат', teacherId: 'T-02', enrolled: [] },
  { email: 'nomin.student@example.com', role: 'student', name: 'Б. Номин', studentId: '23B1NUM1047', enrolled: ['palm', 'face'] },
  { email: 'temuulen.student@example.com', role: 'student', name: 'Т. Тэмүүлэн', studentId: '23B1NUM1162', enrolled: ['palm'] },
  { email: 'khulan.student@example.com', role: 'student', name: 'О. Хулан', studentId: '22B1NUM0951', enrolled: [] },
]

const teacherLogins = String(import.meta.env.VITE_B1ID_TEACHERS ?? '')
  .split(',').map(value => value.trim().toLowerCase()).filter(Boolean)

const sessionKey = 'bioone.b1id.session.v2'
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

type ApiAccount = { id: string; full_name: string; email: string; username: string; services: string[]; palm_enrolled: boolean; face_enrolled?: boolean }

function fromApi(me: ApiAccount): B1idSession {
  const teacher = teacherLogins.includes(me.email.toLowerCase()) || teacherLogins.includes(me.username.toLowerCase())
  const enrolled: Modality[] = [...(me.palm_enrolled ? ['palm' as const] : []), ...(me.face_enrolled ? ['face' as const] : [])]
  const base = { mode: 'api' as const, name: me.full_name, email: me.email, userId: me.id, enrolled, b1idActive: me.services.includes('b1id') }
  if (teacher) return { ...base, role: 'teacher', teacherId: 'T-01' }
  const profile = readServiceProfiles()[me.id]?.b1id // student id / program typed at /register (browser only)
  const studentId = linkAccount({ userId: me.id, name: me.full_name, studentId: profile?.studentId, program: profile?.program, university: profile?.university, enrolled })
  return { ...base, role: 'student', studentId }
}

type Result = { ok: true } | { ok: false; reason: string }

export async function signIn(loginRaw: string, password: string): Promise<Result> {
  const login = loginRaw.trim().toLowerCase()
  const demo = demoAccounts.find(account => account.email === login)
  if (demo && deletedDemo().includes(demo.email)) return { ok: false, reason: 'bad_credentials' }
  if (demo) {
    // Same message for wrong password and unknown account (no account enumeration).
    if (password !== DEMO_PASSWORD) return { ok: false, reason: 'bad_credentials' }
    const { email, role, name, teacherId, studentId, enrolled } = demo
    setSession({ mode: 'demo', role, name, email, teacherId, studentId, enrolled, b1idActive: true })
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
  setSession(fromApi(await response.json()))
  return { ok: true }
}

const deletedKey = 'bioone.b1id.deleted-demo.v1'
function deletedDemo(): string[] {
  try { return JSON.parse(localStorage.getItem(deletedKey) ?? '[]') as string[] } catch { return [] }
}

/**
 * Permanently deletes the signed-in account and clears the session.
 * - Real accounts: DELETE /api/auth/account (httpOnly cookie). GUESS: the backend has no such route yet;
 *   a 404/405 is reported as 'unsupported' and nothing is deleted or signed out, so the user is never told
 *   an account is gone when it is not.
 * - Demo accounts only exist in this browser: they are removed here and can no longer sign in.
 */
export async function deleteAccount(): Promise<Result> {
  const current = session
  if (!current) return { ok: false, reason: 'network' }
  if (current.mode === 'api') {
    let response: Response
    try {
      response = await fetch('/api/auth/account', { method: 'DELETE', credentials: 'same-origin' })
    } catch {
      return { ok: false, reason: 'network' }
    }
    if (response.status === 404 || response.status === 405) return { ok: false, reason: 'unsupported' }
    if (!response.ok && response.status !== 401) return { ok: false, reason: 'network' }
  } else {
    try { localStorage.setItem(deletedKey, JSON.stringify([...new Set([...deletedDemo(), current.email])])) } catch { /* memory only */ }
  }
  removeAccountData(current.studentId, current.userId)
  setSession(null)
  return { ok: true }
}

export async function signOut() {
  const current = session
  setSession(null)
  if (current?.mode === 'api') await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {})
}

/** Re-reads the backend account (enrollment flags, services). Call after palm/face enrollment. */
export async function refreshB1idSession() {
  if (session?.mode !== 'api') return
  try {
    const response = await fetch('/api/auth/me', { credentials: 'same-origin' })
    if (response.status === 401) setSession(null)
    else if (response.ok) setSession(fromApi(await response.json()))
  } catch { /* offline: keep the cached session */ }
}

// A stored backend session may have expired or been revoked: check once per page load.
void refreshB1idSession()
