import { useEffect, useSyncExternalStore } from 'react'
import {
  courses,
  findCourse,
  type Course,
  type DisplayStatus,
  type Modality,
  type Session,
  type SessionKind,
  type Status,
  type Student,
} from './mock'

// B1Attend attendance, read from and written to the BioOne backend (backend/app/attend.py).
// Rosters, class sessions and records live on the server, so a student signing in on their own device sees the
// attendance their teacher recorded. This module keeps a cache of the classes on screen and polls them.
// Records here are keyed by student ID (what the screens show); the server keys them by user id.
// Excuse requests are still kept in this browser only (DEMO): they are not on the server yet.

export type RosterEntry = Student & { userId: string; addedAt: number }

/** Student asks for an excused absence for one class date; the teacher approves or rejects it. */
export type ExcuseRequest = {
  id: string
  studentId: string
  courseId: string
  date: string // YYYY-MM-DD of the class
  reason: string
  status: 'pending' | 'approved' | 'rejected'
  createdAt: number
  decidedAt?: number
}

type CourseState = { roster: RosterEntry[]; sessions: Session[] }
type State = {
  courses: Record<string, CourseState>
  sessions: Session[] // all loaded sessions, flattened (stable array for useSyncExternalStore)
  directory: RosterEntry[] // every student on a loaded roster
  excuses: ExcuseRequest[]
  error: boolean // last request could not reach the backend
}

const excuseKey = 'bioone.b1attend.excuses.v1'
const listeners = new Set<() => void>()

function loadExcuses(): ExcuseRequest[] {
  try { return JSON.parse(localStorage.getItem(excuseKey) ?? '[]') as ExcuseRequest[] } catch { return [] }
}

let state: State = { courses: {}, sessions: [], directory: [], excuses: loadExcuses(), error: false }

function commit(next: Partial<State>) {
  state = { ...state, ...next }
  if (next.courses) {
    const all = Object.values(state.courses)
    state.sessions = all.flatMap(item => item.sessions)
    const seen = new Map<string, RosterEntry>()
    all.forEach(item => item.roster.forEach(entry => seen.set(entry.id, entry)))
    state.directory = [...seen.values()]
  }
  if (next.excuses) {
    try { localStorage.setItem(excuseKey, JSON.stringify(state.excuses)) } catch { /* memory only */ }
  }
  listeners.forEach(listener => listener())
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', event => {
    if (event.key === excuseKey) commit({ excuses: loadExcuses() })
  })
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export const useSessions = () => useSyncExternalStore(subscribe, () => state.sessions)
/** Students on the loaded rosters. Passed to findStudent / rosterOf by the screens. */
export const useLinked = () => useSyncExternalStore(subscribe, () => state.directory)
export const useExcuses = () => useSyncExternalStore(subscribe, () => state.excuses)
export const useRosterEdits = () => useSyncExternalStore(subscribe, () => state.courses)
export const useBackendError = () => useSyncExternalStore(subscribe, () => state.error)

// --- Server shapes --------------------------------------------------------------------------------

type ApiStudent = { user_id: string; full_name: string; university: string; student_id: string; program: string; enrolled: Modality[] }
type ApiRecord = { status: Status; method: 'palm' | 'face' | 'manual'; score: number | null; edited: boolean; at: number }
type ApiSession = { id: string; opened_at: number; closed_at: number | null; kind?: SessionKind; records: Record<string, ApiRecord> }
type ApiCourse = { course_id: string; roster: (ApiStudent & { added_at: number })[]; sessions: ApiSession[] }

const entryOf = (s: ApiStudent & { added_at: number }): RosterEntry =>
  ({ id: s.student_id, name: s.full_name, program: s.program, enrolled: s.enrolled, university: s.university, userId: s.user_id, addedAt: s.added_at })

/** Server records are keyed by user id; the screens use student IDs. */
function sessionsOf(courseId: string, list: ApiSession[], studentIdOf: (userId: string) => string | undefined): Session[] {
  return list.map(item => {
    const records: Session['records'] = {}
    Object.entries(item.records).forEach(([userId, r]) => {
      const id = studentIdOf(userId)
      if (id) records[id] = { status: r.status, method: r.method, at: r.at, edited: r.edited || undefined }
    })
    return { id: item.id, courseId, openedAt: item.opened_at, closedAt: item.closed_at ?? undefined, kind: item.kind ?? 'lecture', records }
  })
}

function storeCourse(body: ApiCourse) {
  const roster = body.roster.map(entryOf)
  // Students removed from the class keep their old records: remember their IDs from earlier loads.
  const known = new Map(state.directory.map(entry => [entry.userId, entry.id]))
  roster.forEach(entry => known.set(entry.userId, entry.id))
  const sessions = sessionsOf(body.course_id, body.sessions, userId => known.get(userId))
  commit({ courses: { ...state.courses, [body.course_id]: { roster, sessions } }, error: false })
}

async function call<T>(path: string, init?: RequestInit): Promise<{ ok: true; data: T } | { ok: false; status: number; code: string }> {
  let response: Response
  try {
    response = await fetch(`/api/b1attend${path}`, {
      credentials: 'same-origin', ...init,
      headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    })
  } catch {
    commit({ error: true })
    return { ok: false, status: 0, code: 'network' }
  }
  const body = await response.json().catch(() => ({}))
  if (!response.ok) return { ok: false, status: response.status, code: typeof body.detail === 'string' ? body.detail : `http_${response.status}` }
  return { ok: true, data: body as T }
}

export async function loadCourse(courseId: string) {
  const result = await call<ApiCourse>(`/courses/${courseId}`)
  if (result.ok) storeCourse(result.data)
  return result.ok
}

/** Teacher screens: keep these classes fresh (other devices, the camera) while they are on screen. */
export function useCourseSync(courseIds: string[], everyMs = 4000) {
  const key = courseIds.join(',')
  useEffect(() => {
    const ids = key ? key.split(',') : []
    const refresh = () => { ids.forEach(id => void loadCourse(id)) }
    refresh()
    const timer = setInterval(refresh, everyMs)
    return () => clearInterval(timer)
  }, [key, everyMs])
}

type ApiMe = { user_id: string; student: { student_id: string; university: string; program: string } | null;
  courses: { course_id: string; added_at: number; sessions: ApiSession[] }[] }

/** Student screen: their own classes and records (GET /api/b1attend/me, session cookie). */
export function useMyAttendance(self: { name: string; enrolled: Modality[] } | null, everyMs = 8000) {
  const name = self?.name ?? ''
  const enrolled = (self?.enrolled ?? []).join(',')
  useEffect(() => {
    if (!name) return
    let alive = true
    const refresh = async () => {
      const result = await call<ApiMe>('/me')
      if (!alive || !result.ok || !result.data.student) return
      const { student, user_id: userId } = result.data
      const next: Record<string, CourseState> = {}
      result.data.courses.forEach(item => {
        const entry: RosterEntry = { id: student.student_id, name, program: student.program, university: student.university,
          enrolled: enrolled ? (enrolled.split(',') as Modality[]) : [], userId, addedAt: item.added_at }
        next[item.course_id] = { roster: [entry], sessions: sessionsOf(item.course_id, item.sessions, id => (id === userId ? student.student_id : undefined)) }
      })
      commit({ courses: next, error: false })
    }
    void refresh()
    const timer = setInterval(() => void refresh(), everyMs)
    return () => { alive = false; clearInterval(timer) }
  }, [name, enrolled, everyMs])
}

/** Forget cached classes (sign-out or account switch), so one person never sees another's cache. */
export function clearAttendanceCache() {
  commit({ courses: {} })
}

// --- Directory and roster ---------------------------------------------------------------------------

export function findStudent(id: string | null | undefined, directory: Student[] = state.directory): Student | undefined {
  return directory.find(student => student.id === id) ?? state.directory.find(student => student.id === id)
}

/** Class roster (student IDs). With `session`, students added after that session ended are left out. */
export function rosterOf(course: Course, _directory?: Student[], session?: Session): string[] {
  const roster = state.courses[course.id]?.roster ?? []
  return roster.filter(entry => !session?.closedAt || entry.addedAt <= session.closedAt).map(entry => entry.id)
}

/** When a student joined this class. Sessions before that do not count for them. */
export function joinedAt(courseId: string, studentId: string) {
  return state.courses[courseId]?.roster.find(entry => entry.id === studentId)?.addedAt ?? 0
}

export type AddResult =
  | { kind: 'added' | 'already'; student: RosterEntry }
  | { kind: 'not_found' | 'invalid' | 'network' }

/** Adds a registered B1Attend student to the class by university and student ID (checked on the server). */
export async function addToRoster(courseId: string, university: string, studentId: string): Promise<AddResult> {
  const result = await call<{ added: boolean; student: ApiStudent; course: ApiCourse }>(`/courses/${courseId}/roster`, {
    method: 'POST', body: JSON.stringify({ university, student_id: studentId }),
  })
  if (!result.ok) return { kind: result.code === 'student_not_found' ? 'not_found' : result.status === 422 ? 'invalid' : 'network' }
  storeCourse(result.data.course)
  const entry = state.courses[courseId].roster.find(item => item.userId === result.data.student.user_id)!
  return { kind: result.data.added ? 'added' : 'already', student: entry }
}

/** Takes a student off one class. Past attendance records are kept. */
export async function removeFromRoster(courseId: string, studentId: string) {
  const entry = state.courses[courseId]?.roster.find(item => item.id === studentId)
  if (!entry) return false
  const result = await call<ApiCourse>(`/courses/${courseId}/roster/${entry.userId}`, { method: 'DELETE' })
  if (result.ok) storeCourse(result.data)
  return result.ok
}

// --- Sessions ----------------------------------------------------------------------------------------

const courseOfSession = (sessionId: string) => state.sessions.find(item => item.id === sessionId)?.courseId

/** Opens check-in (or returns the one already open). */
export async function openSession(courseId: string, kind: SessionKind = 'lecture'): Promise<Session | null> {
  const result = await call<ApiCourse>(`/courses/${courseId}/sessions`, { method: 'POST', body: JSON.stringify({ kind }) })
  if (!result.ok) return null
  storeCourse(result.data)
  return openSessionFor(state.sessions, courseId) ?? null
}

/** Records a class that already took place (one closed session in that week) for the teacher to fill in. */
export async function addSessionOn(courseId: string, kind: SessionKind, date: string): Promise<boolean> {
  const result = await call<ApiCourse>(`/courses/${courseId}/sessions`, { method: 'POST', body: JSON.stringify({ kind, date }) })
  if (result.ok) storeCourse(result.data)
  return result.ok
}

export async function closeSession(sessionId: string) {
  const result = await call<ApiCourse>(`/sessions/${sessionId}/close`, { method: 'POST' })
  if (result.ok) storeCourse(result.data)
}

/** Teacher correction. `null` clears the record (back to waiting / unmarked). */
export async function setStatus(sessionId: string, studentId: string, status: Status | null) {
  const courseId = courseOfSession(sessionId)
  const entry = state.directory.find(item => item.id === studentId)
  if (!courseId || !entry) return
  const result = await call<ApiCourse>(`/sessions/${sessionId}/records/${entry.userId}`, { method: 'PUT', body: JSON.stringify({ status }) })
  if (result.ok) storeCourse(result.data)
}

export type CheckInResult =
  | { kind: 'ok' | 'late' | 'already'; studentId: string; name: string; at: number; score: number | null; gallery: number }
  | { kind: 'no-match'; score: number | null; gallery: number }
  | { kind: 'closed' }
  | { kind: 'error'; code: string }

/** Palm or face crops for an open session. The server searches only that class roster and records the check-in. */
export async function identifyAndCheckIn(sessionId: string, modality: Modality, samples: string[]): Promise<CheckInResult> {
  const result = await call<{ outcome: 'ok' | 'late' | 'already' | 'no_match'; student_id?: string; full_name?: string; at?: number; score: number | null; gallery_size: number }>(
    `/sessions/${sessionId}/identify`, { method: 'POST', body: JSON.stringify({ modality, samples }) })
  if (!result.ok) return result.code === 'session_closed' ? { kind: 'closed' } : { kind: 'error', code: result.code }
  const body = result.data
  const courseId = courseOfSession(sessionId)
  if (courseId) void loadCourse(courseId)
  if (body.outcome === 'no_match') return { kind: 'no-match', score: body.score, gallery: body.gallery_size }
  return { kind: body.outcome, studentId: body.student_id!, name: body.full_name!, at: body.at!, score: body.score, gallery: body.gallery_size }
}

// --- Excused-absence requests (browser only for now) -------------------------------------------------

export const dayKey = (ms: number) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function requestExcuse(input: { studentId: string; courseId: string; date: string; reason: string }) {
  const duplicate = state.excuses.find(item => item.studentId === input.studentId && item.courseId === input.courseId
    && item.date === input.date && item.status !== 'rejected')
  if (duplicate) return false
  const request: ExcuseRequest = { ...input, id: `EX-${Date.now()}`, status: 'pending', createdAt: Date.now() }
  commit({ excuses: [...state.excuses, request] })
  return true
}

/** Teacher decision. Approving marks that class date as excused on the server, unless the student came after all. */
export function decideExcuse(id: string, approve: boolean) {
  const request = state.excuses.find(item => item.id === id)
  if (!request || request.status !== 'pending') return
  commit({ excuses: state.excuses.map(item => (item.id === id ? { ...item, status: approve ? 'approved' : 'rejected', decidedAt: Date.now() } : item)) })
  if (!approve) return
  state.sessions
    .filter(session => session.courseId === request.courseId && dayKey(session.openedAt) === request.date)
    .forEach(session => {
      const previous = session.records[request.studentId]
      if (!previous || previous.status === 'absent') void setStatus(session.id, request.studentId, 'excused')
    })
}

/** Drops a deleted account's excuse requests from this browser (the server deletes everything else). */
export function removeAccountData(studentId: string | undefined) {
  if (studentId) commit({ excuses: state.excuses.filter(item => item.studentId !== studentId) })
  clearAttendanceCache()
}

export function coursesOfStudent(studentId: string) {
  return courses.filter(course => rosterOf(course).includes(studentId))
}

// --- Selectors -----------------------------------------------------------------------------------------

export const sessionsFor = (sessions: Session[], courseId: string) =>
  sessions.filter(session => session.courseId === courseId).sort((a, b) => b.openedAt - a.openedAt)

export const openSessionFor = (sessions: Session[], courseId: string) =>
  sessions.find(session => session.courseId === courseId && !session.closedAt)

/** A class counts as held once attendance was opened and closed AND at least one student has a record (checked in,
    or marked by the teacher). A date that was added or closed with nobody recorded was never really taken, so nobody is absent. */
export const wasHeld = (session: Session | undefined) => Boolean(session?.closedAt && Object.keys(session.records).length > 0)

export function statusOf(session: Session | undefined, studentId: string): DisplayStatus {
  const record = session?.records[studentId]
  if (record) return record.status
  return wasHeld(session) ? 'absent' : 'waiting'
}

export function summarize(session: Session | undefined, roster: string[]) {
  const counts: Record<DisplayStatus, number> = { present: 0, late: 0, absent: 0, excused: 0, waiting: 0 }
  roster.forEach(id => {
    counts[statusOf(session, id)] += 1
  })
  return { counts, attended: counts.present + counts.late, total: roster.length }
}

/** Share of closed sessions a student attended (present or late). */
export function studentRate(sessions: Session[], courseId: string, studentId: string, since = 0) {
  const closed = sessions.filter(session => session.courseId === courseId && wasHeld(session) && session.closedAt! >= since)
  if (!closed.length) return null
  const attended = closed.filter(session => ['present', 'late'].includes(statusOf(session, studentId))).length
  return { attended, total: closed.length, rate: Math.round((attended / closed.length) * 100) }
}

export { findCourse }
