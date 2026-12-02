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
type State = { version: 3; sessions: Session[]; linked: LinkedStudent[] }

const storageKey = 'bioone.b1id.demo.v3'
const listeners = new Set<() => void>()

function fresh(): State {
  return { version: 3, sessions: seedSessions(), linked: [] }
}

function load(): State {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<State>
      if (parsed?.version === 3 && Array.isArray(parsed.sessions) && Array.isArray(parsed.linked)) return parsed as State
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

// Directory: demo students plus linked real accounts.

export function findStudent(id: string | null | undefined, linked = state.linked): Student | undefined {
  return demoStudents.find(student => student.id === id) ?? linked.find(student => student.id === id)
}

/** Class roster. With `session`, linked accounts that joined after that session ended are left out. */
export function rosterOf(course: Course, linked = state.linked, session?: Session): string[] {
  const joined = linked.filter(student => student.courseIds.includes(course.id)
    && (!session?.closedAt || student.joinedAt <= session.closedAt))
  return [...course.studentIds, ...joined.map(student => student.id)]
}

export function coursesOfStudent(studentId: string, linked = state.linked) {
  return courses.filter(course => rosterOf(course, linked).includes(studentId))
}

/** Adds or refreshes a real backend account as a B1ID student. Returns its student id. */
export function linkAccount(input: { userId: string; name: string; studentId?: string; program?: string; enrolled: Modality[] }) {
  const existing = state.linked.find(student => student.userId === input.userId)
  const id = existing?.id ?? (input.studentId?.trim() || `U-${input.userId.slice(0, 6).toUpperCase()}`)
  const entry: LinkedStudent = {
    id,
    userId: input.userId,
    name: input.name,
    program: input.program || existing?.program || 'Computer science',
    enrolled: input.enrolled,
    courseIds: existing?.courseIds ?? DEFAULT_LINKED_COURSES,
    joinedAt: existing?.joinedAt ?? Date.now(),
  }
  if (JSON.stringify(existing) !== JSON.stringify(entry)) {
    commit({ linked: [...state.linked.filter(student => student.userId !== input.userId), entry] })
  }
  return id
}

// Sessions

function update(id: string, change: (session: Session) => Session) {
  commit({ sessions: state.sessions.map(session => (session.id === id ? change(session) : session)) })
}

export function openSession(courseId: string) {
  const existing = state.sessions.find(session => session.courseId === courseId && !session.closedAt)
  if (existing) return existing
  const now = Date.now()
  const session: Session = { id: `${courseId}-${now}`, courseId, openedAt: now, records: {} }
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
  commit({ sessions: fresh().sessions })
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
