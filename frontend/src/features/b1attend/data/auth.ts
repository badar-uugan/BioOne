// B1Attend sign-in. The account decides the role: there is no role picker.
// - Fictional demo accounts (below) sign in inside the browser, so the demo works without the backend.
// - Real BioOne accounts (made at /register) sign in through POST /api/auth/login (httpOnly cookie).
//   The backend has no instructor role yet, so real accounts are students unless their email or
//   username is listed in VITE_B1ATTEND_TEACHERS (comma separated). GUESS until a b1attend role table exists.
import { useSyncExternalStore } from 'react'
import { readServiceProfiles } from '../../account/serviceProfiles'
import { apiLogin, apiLogout, onAccountChange, refreshAccount, type ApiMe } from '../../../shared/session'
import type { Modality } from './mock'
import { clearAttendanceCache, removeAccountData } from './store'

export type Role = 'teacher' | 'student'
export type B1attendSession = {
  mode: 'demo' | 'api'
  role: Role
  name: string
  email: string
  teacherId?: string // demo teacher id (T-01 …) whose classes are shown
  university?: string // student's university (num / ufe / muls / must): decides which classes they see
  studentId?: string // roster id (e.g. 23B1NUM1047 … or a linked real account)
  userId?: string // backend user id, real accounts only
  enrolled: Modality[]
  avatar?: string | null // profile picture (data URL) of a real account
  b1attendActive: boolean // the account joined B1Attend (backend user_services), or a demo account
}

export const DEMO_PASSWORD = 'demo-pass-123'

type DemoAccount = { email: string; role: Role; name: string; teacherId?: string; studentId?: string; enrolled: Modality[] }
export const demoAccounts: DemoAccount[] = [
  { email: 'oyunchimeg.teacher@example.com', role: 'teacher', name: 'Д. Оюунчимэг', teacherId: 'T-01', enrolled: [] },
  { email: 'ganbat.teacher@example.com', role: 'teacher', name: 'Б. Ганбат', teacherId: 'T-02', enrolled: [] },
  { email: 'sarangerel.teacher@example.com', role: 'teacher', name: 'С. Сарангэрэл', teacherId: 'T-03', enrolled: [] },
  { email: 'enkhtuya.teacher@example.com', role: 'teacher', name: 'Н. Энхтуяа', teacherId: 'T-04', enrolled: [] },
  { email: 'baatar.teacher@example.com', role: 'teacher', name: 'Ц. Баатар', teacherId: 'T-05', enrolled: [] },
  { email: 'sarnai.teacher@example.com', role: 'teacher', name: 'Д. Сарнай', teacherId: 'T-06', enrolled: [] },
  { email: 'munkhbat.teacher@example.com', role: 'teacher', name: 'Б. Мөнхбат', teacherId: 'T-07', enrolled: [] },
]

const teacherLogins = String(import.meta.env.VITE_B1ATTEND_TEACHERS ?? '')
  .split(',').map(value => value.trim().toLowerCase()).filter(Boolean)

const sessionKey = 'bioone.b1attend.session.v2'
const listeners = new Set<() => void>()

function loadSession(): B1attendSession | null {
  try {
    const raw = sessionStorage.getItem(sessionKey)
    return raw ? (JSON.parse(raw) as B1attendSession) : null
  } catch {
    return null
  }
}
let session = loadSession()

function setSession(next: B1attendSession | null) {
  session = next
  try {
    if (next) sessionStorage.setItem(sessionKey, JSON.stringify(next))
    else sessionStorage.removeItem(sessionKey)
  } catch { /* memory only */ }
  listeners.forEach(listener => listener())
}

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
export const useB1attendSession = () => useSyncExternalStore(subscribe, () => session)

function fromApi(me: ApiMe): B1attendSession {
  const teacher = teacherLogins.includes((me.email ?? '').toLowerCase()) || teacherLogins.includes(me.username.toLowerCase())
  const enrolled: Modality[] = [...(me.palm_enrolled ? ['palm' as const] : []), ...(me.face_enrolled ? ['face' as const] : [])]
  const base = { mode: 'api' as const, name: me.full_name, email: me.email ?? me.username, userId: me.id, avatar: me.avatar, enrolled, b1attendActive: me.services.includes('b1attend') }
  if (teacher) return { ...base, role: 'teacher', teacherId: 'T-01' }
  // Student ID, university and program from registration (server), or the old browser-only copy for older accounts.
  const old = readServiceProfiles()[me.id]?.b1attend
  const profile = me.student ? { studentId: me.student.student_id, program: me.student.program, university: me.student.university } : old
  return { ...base, role: 'student', studentId: profile?.studentId, university: profile?.university }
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
    setSession({ mode: 'demo', role, name, email, teacherId, studentId, enrolled, b1attendActive: true })
    return { ok: true }
  }
  const result = await apiLogin(login, password)
  if (!result.ok) return { ok: false, reason: result.reason }
  setSession(fromApi(result.me))
  return { ok: true }
}

const deletedKey = 'bioone.b1attend.deleted-demo.v1'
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
  removeAccountData(current.studentId)
  setSession(null)
  return { ok: true }
}

/** Landing-page "Demo": opens one of the hardcoded teachers' dashboards without a password. */
export function startTeacherDemo(teacherId: string) {
  const teacher = demoAccounts.find(account => account.teacherId === teacherId)!
  setSession({ mode: 'demo', role: 'teacher', name: teacher.name, email: teacher.email, teacherId: teacher.teacherId, enrolled: [], b1attendActive: true })
}

/** Leaves the teacher demo and gives the signed-in BioOne account its own session back (if there is one). */
export async function endTeacherDemo() {
  if (session?.mode !== 'demo' || session.role !== 'teacher') return
  setSession(null)
  await refreshAccount()
}

export async function signOut() {
  const current = session
  setSession(null)
  clearAttendanceCache()
  if (current?.mode === 'api') await apiLogout()
}

/** Re-reads the backend account (enrollment flags, services). Call after palm/face enrollment. */
export async function refreshB1attendSession() {
  if (session?.mode !== 'api') return
  await refreshAccount()
}

// The BioOne login is shared: signing in or out in B1Pay (or on /login) reaches this store through the same event.
// A teacher demo session is separate from the account and is never replaced by it.
onAccountChange(me => {
  if (me) { if (session?.mode !== 'demo') setSession(fromApi(me)) }
  else if (session?.mode === 'api') { setSession(null); clearAttendanceCache() }
})
// The cookie is the truth: check once per page load, even if this tab has no cached student session yet.
if (session?.mode !== 'demo') void refreshAccount()

/** Demo teachers have no backend account: their profile edits only change this browser tab's session. */
export function updateDemoProfile(input: { name: string; email: string }) {
  if (session?.mode !== 'demo') return
  setSession({ ...session, name: input.name.trim() || session.name, email: input.email.trim() || session.email })
}
