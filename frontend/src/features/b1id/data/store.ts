import { useSyncExternalStore } from 'react'
import {
  LATE_AFTER_MINUTES,
  findCourse,
  seedSessions,
  type Course,
  type DisplayStatus,
  type Method,
  type Session,
  type Status,
} from './mock'

// Demo-only attendance store. State lives in localStorage so a teacher tab and a
// student tab on the same browser see each other's changes. Replace with API calls
// when the backend attendance endpoints exist.

type State = { version: 2; sessions: Session[] }

const storageKey = 'bioone.b1id.demo.v2'
const listeners = new Set<() => void>()

function fresh(): State {
  return { version: 2, sessions: seedSessions() }
}

function load(): State {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<State>
      if (parsed?.version === 2 && Array.isArray(parsed.sessions)) return parsed as State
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

function commit(sessions: Session[]) {
  state = { version: 2, sessions }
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

export function useSessions() {
  return useSyncExternalStore(subscribe, () => state.sessions)
}

function update(id: string, change: (session: Session) => Session) {
  commit(state.sessions.map(session => (session.id === id ? change(session) : session)))
}

export function openSession(courseId: string) {
  const existing = state.sessions.find(session => session.courseId === courseId && !session.closedAt)
  if (existing) return existing
  const now = Date.now()
  const session: Session = { id: `${courseId}-${now}`, courseId, openedAt: now, records: {} }
  commit([...state.sessions, session])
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

export type CheckInResult = 'ok' | 'already' | 'closed' | 'not-enrolled'

export function checkIn(courseId: string, studentId: string, method: Method): CheckInResult {
  const course = findCourse(courseId)
  if (!course?.studentIds.includes(studentId)) return 'not-enrolled'
  const session = state.sessions.find(item => item.courseId === courseId && !item.closedAt)
  if (!session) return 'closed'
  if (session.records[studentId]) return 'already'
  const now = Date.now()
  const status: Status = now - session.openedAt > LATE_AFTER_MINUTES * 60_000 ? 'late' : 'present'
  update(session.id, item => ({ ...item, records: { ...item.records, [studentId]: { status, method, at: now } } }))
  return 'ok'
}

export function resetDemo() {
  commit(fresh().sessions)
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

export function summarize(session: Session | undefined, course: Course) {
  const counts: Record<DisplayStatus, number> = { present: 0, late: 0, absent: 0, excused: 0, waiting: 0 }
  course.studentIds.forEach(id => {
    counts[statusOf(session, id)] += 1
  })
  return { counts, attended: counts.present + counts.late, total: course.studentIds.length }
}

/** Share of closed sessions a student attended (present or late). */
export function studentRate(sessions: Session[], courseId: string, studentId: string) {
  const closed = sessions.filter(session => session.courseId === courseId && session.closedAt)
  if (!closed.length) return null
  const attended = closed.filter(session => ['present', 'late'].includes(statusOf(session, studentId))).length
  return { attended, total: closed.length, rate: Math.round((attended / closed.length) * 100) }
}
