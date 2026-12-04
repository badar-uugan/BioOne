import { useSyncExternalStore } from 'react'
import {
  DEFAULT_LINKED_COURSES,
  LATE_AFTER_MINUTES,
  courses,
  findCourse,
  seedSessions,
  students as demoStudents,
  type Course,
  type DisplayStatus,
  type Method,
  type Modality,
  type Session,
  type Status,
  type Student,
} from './mock'

// Demo-only attendance store (no backend tables yet). State lives in localStorage so the
// teacher dashboard, the student dashboard and the /demo-checkin terminal open in different
// tabs of the same browser see each other's changes.
// `linked` holds real BioOne accounts (backend user id) that signed in to B1ID as students:
// they join demo classes so the terminal can find them with real palm 1:N.

export type LinkedStudent = Student & { userId: string; courseIds: string[]; joinedAt: number }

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

/** Teacher edits to a class roster on top of the demo course list. */
type RosterEdits = { added: Record<string, string[]>; removed: Record<string, string[]>; students: Student[]; addedAt?: Record<string, number> }

type State = { version: 3; sessions: Session[]; linked: LinkedStudent[]; excuses: ExcuseRequest[]; roster: RosterEdits }
const emptyRoster = (): RosterEdits => ({ added: {}, removed: {}, students: [] })

const storageKey = 'bioone.b1id.demo.v4'
const listeners = new Set<() => void>()

function fresh(): State {
  return { version: 3, sessions: seedSessions(), linked: [], excuses: [], roster: emptyRoster() }
}

function load(): State {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<State>
      if (parsed?.version === 3 && Array.isArray(parsed.sessions) && Array.isArray(parsed.linked)) {
        return { excuses: [], roster: emptyRoster(), ...parsed } as State
      }
    }
  } catch {
    // Unavailable or corrupt storage falls back to the seeded demo.
  }
  return fresh()
}

let state = load()

function emit() {
  listeners.forEach(listener => listener())
}

function commit(next: Partial<State>) {
  state = { ...state, ...next, version: 3 }
  try {
    localStorage.setItem(storageKey, JSON.stringify(state))
  } catch {
    // The demo keeps working in memory.
  }
  emit()
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', event => {
    if (event.key !== storageKey) return
    state = load()
    emit()
  })
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const useSessions = () => useSyncExternalStore(subscribe, () => state.sessions)
export const useLinked = () => useSyncExternalStore(subscribe, () => state.linked)
export const useExcuses = () => useSyncExternalStore(subscribe, () => state.excuses)
export const useRosterEdits = () => useSyncExternalStore(subscribe, () => state.roster)

// Directory: demo students plus linked real accounts.

export function findStudent(id: string | null | undefined, linked = state.linked): Student | undefined {
  return demoStudents.find(student => student.id === id) ?? linked.find(student => student.id === id)
    ?? state.roster.students.find(student => student.id === id)
}

/** Class roster. With `session`, linked accounts that joined after that session ended are left out. */
export function rosterOf(course: Course, linked = state.linked, session?: Session): string[] {
  const joined = linked.filter(student => student.courseIds.includes(course.id)
    && (!session?.closedAt || student.joinedAt <= session.closedAt))
  const removed = new Set(state.roster.removed[course.id] ?? [])
  const added = (state.roster.added[course.id] ?? []).filter(id => !session?.closedAt || joinedAt(course.id, id) <= session.closedAt)
  const ids = [...course.studentIds, ...added, ...joined.map(student => student.id)]
  return [...new Set(ids)].filter(id => !removed.has(id))
}

/** When a student joined this class (0 = from the start). Sessions before that do not count for them. */
export function joinedAt(courseId: string, studentId: string) {
  return state.linked.find(student => student.id === studentId)?.joinedAt
    ?? state.roster.addedAt?.[`${courseId}:${studentId}`] ?? 0
}

// Roster management (teacher)

export type AddResult = 'added' | 'already' | 'restored'

/** Adds a student to one class. `name` is only needed for someone not yet in the directory. */
export function addToRoster(courseId: string, student: { id: string; name: string; program?: string; university?: string }): AddResult {
  const course = findCourse(courseId)
  if (!course) return 'already'
  const removed = state.roster.removed[courseId] ?? []
  if (removed.includes(student.id)) {
    commit({ roster: { ...state.roster, removed: { ...state.roster.removed, [courseId]: removed.filter(id => id !== student.id) } } })
    return 'restored'
  }
  if (rosterOf(course).includes(student.id)) return 'already'
  const known = findStudent(student.id)
  const students = known ? state.roster.students : [...state.roster.students,
    { id: student.id, name: student.name, program: student.program ?? 'Computer science', enrolled: [], university: student.university }]
  commit({ roster: { ...state.roster, students, added: { ...state.roster.added, [courseId]: [...(state.roster.added[courseId] ?? []), student.id] },
    addedAt: { ...state.roster.addedAt, [`${courseId}:${student.id}`]: Date.now() } } })
  return 'added'
}

/** Takes a student off one class. Past attendance records are kept. */
export function removeFromRoster(courseId: string, studentId: string) {
  const removed = state.roster.removed[courseId] ?? []
  if (removed.includes(studentId)) return
  commit({ roster: { ...state.roster, removed: { ...state.roster.removed, [courseId]: [...removed, studentId] } } })
}

// Excused-absence requests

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

/** Teacher decision. Approving marks that class date as excused (also for a session that already happened). */
export function decideExcuse(id: string, approve: boolean) {
  const request = state.excuses.find(item => item.id === id)
  if (!request || request.status !== 'pending') return
  const decided: ExcuseRequest = { ...request, status: approve ? 'approved' : 'rejected', decidedAt: Date.now() }
  let sessions = state.sessions
  if (approve) {
    sessions = sessions.map(session => {
      if (session.courseId !== request.courseId || dayKey(session.openedAt) !== request.date) return session
      const previous = session.records[request.studentId]
      if (previous && previous.status !== 'absent') return session // they came after all: keep the check-in
      return { ...session, records: { ...session.records, [request.studentId]: { status: 'excused', method: 'manual', at: previous?.at ?? session.openedAt, edited: true } } }
    })
  }
  commit({ sessions, excuses: state.excuses.map(item => (item.id === id ? decided : item)) })
}

/** Approved excuse for a class date that had no session yet: applied when that session opens. */
function approvedExcuses(courseId: string, openedAt: number) {
  const day = dayKey(openedAt)
  return state.excuses.filter(item => item.status === 'approved' && item.courseId === courseId && item.date === day)
}

export function coursesOfStudent(studentId: string, linked = state.linked) {
  return courses.filter(course => rosterOf(course, linked).includes(studentId))
}

/** Adds or refreshes a real backend account as a B1ID student. Returns its student id. */
export function linkAccount(input: { userId: string; name: string; studentId?: string; program?: string; university?: string; enrolled: Modality[] }) {
  const existing = state.linked.find(student => student.userId === input.userId)
  const id = existing?.id ?? (input.studentId?.trim() || `U-${input.userId.slice(0, 6).toUpperCase()}`)
  const entry: LinkedStudent = {
    id,
    userId: input.userId,
    name: input.name,
    program: input.program || existing?.program || 'Computer science',
    enrolled: input.enrolled,
    university: input.university ?? existing?.university,
    courseIds: existing?.courseIds ?? DEFAULT_LINKED_COURSES,
    joinedAt: existing?.joinedAt ?? Date.now(),
  }
  if (JSON.stringify(existing) !== JSON.stringify(entry)) {
    commit({ linked: [...state.linked.filter(student => student.userId !== input.userId), entry] })
  }
  return id
}

/** Removes a deleted account from the demo store: roster entry, attendance records and excuse requests. */
export function removeAccountData(studentId: string | undefined, userId: string | undefined) {
  if (!studentId && !userId) return
  commit({
    linked: state.linked.filter(student => student.userId !== userId && student.id !== studentId),
    sessions: state.sessions.map(session => {
      if (!studentId || !(studentId in session.records)) return session
      const records = { ...session.records }
      delete records[studentId]
      return { ...session, records }
    }),
    excuses: studentId ? state.excuses.filter(item => item.studentId !== studentId) : state.excuses,
  })
}

// Sessions

function update(id: string, change: (session: Session) => Session) {
  commit({ sessions: state.sessions.map(session => (session.id === id ? change(session) : session)) })
}

export function openSession(courseId: string) {
  const existing = state.sessions.find(session => session.courseId === courseId && !session.closedAt)
  if (existing) return existing
  const now = Date.now()
  const records: Session['records'] = {}
  approvedExcuses(courseId, now).forEach(item => { records[item.studentId] = { status: 'excused', method: 'manual', at: now, edited: true } })
  const session: Session = { id: `${courseId}-${now}`, courseId, openedAt: now, records }
  commit({ sessions: [...state.sessions, session] })
  return session
}

export function closeSession(id: string) {
  update(id, session => (session.closedAt ? session : { ...session, closedAt: Date.now() }))
}

/** Instructor correction. `null` clears the record (back to waiting / unmarked). */
export function setStatus(sessionId: string, studentId: string, status: Status | null) {
  update(sessionId, session => {
    const records = { ...session.records }
    const previous = records[studentId]
    if (status === null) delete records[studentId]
    else records[studentId] = { status, method: previous?.method ?? 'manual', at: previous?.at ?? Date.now(), edited: true }
    return { ...session, records }
  })
}

export type CheckInResult =
  | { kind: 'ok'; status: Status; at: number }
  | { kind: 'already'; status: Status; at: number }
  | { kind: 'closed' }
  | { kind: 'not-enrolled' }

export function checkIn(courseId: string, studentId: string, method: Method): CheckInResult {
  const course = findCourse(courseId)
  if (!course || !rosterOf(course).includes(studentId)) return { kind: 'not-enrolled' }
  const session = state.sessions.find(item => item.courseId === courseId && !item.closedAt)
  if (!session) return { kind: 'closed' }
  const previous = session.records[studentId]
  if (previous) return { kind: 'already', status: previous.status, at: previous.at }
  const now = Date.now()
  const status: Status = now - session.openedAt > LATE_AFTER_MINUTES * 60_000 ? 'late' : 'present'
  update(session.id, item => ({ ...item, records: { ...item.records, [studentId]: { status, method, at: now } } }))
  return { kind: 'ok', status, at: now }
}

/** Clears attendance back to the seeded demo. Linked real accounts stay in their classes. */
export function resetDemo() {
  commit({ sessions: fresh().sessions, excuses: [], roster: emptyRoster() })
}

// Selectors

export const sessionsFor = (sessions: Session[], courseId: string) =>
  sessions.filter(session => session.courseId === courseId).sort((a, b) => b.openedAt - a.openedAt)

export const openSessionFor = (sessions: Session[], courseId: string) =>
  sessions.find(session => session.courseId === courseId && !session.closedAt)

export function statusOf(session: Session | undefined, studentId: string): DisplayStatus {
  const record = session?.records[studentId]
  if (record) return record.status
  return session?.closedAt ? 'absent' : 'waiting'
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
  const closed = sessions.filter(session => session.courseId === courseId && session.closedAt && session.closedAt >= since)
  if (!closed.length) return null
  const attended = closed.filter(session => ['present', 'late'].includes(statusOf(session, studentId))).length
  return { attended, total: closed.length, rate: Math.round((attended / closed.length) * 100) }
}
