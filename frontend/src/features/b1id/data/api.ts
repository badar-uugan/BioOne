import { useCallback, useEffect, useRef, useState } from 'react'
import type { AttendanceRecord, ClassSession, CourseDetail, CourseSummary, Method, Status } from './types'

type Raw = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any -- JSON from our own backend, mapped below

export type ApiResult<T> = { ok: true; data: T } | { ok: false; code: string }

async function call<T>(method: string, path: string, body?: unknown): Promise<ApiResult<T>> {
  let response: Response
  try {
    response = await fetch(`/api/b1id${path}`, {
      method, credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    return { ok: false, code: 'network' }
  }
  const json = await response.json().catch(() => ({}))
  if (!response.ok) return { ok: false, code: response.status === 422 ? 'invalid_input' : typeof json.detail === 'string' ? json.detail : 'network' }
  return { ok: true, data: json as T }
}

const ms = (iso: string | null | undefined) => (iso ? new Date(iso).getTime() : undefined)

function mapSession(raw: Raw): ClassSession {
  const records: Record<string, AttendanceRecord> = {}
  Object.entries(raw.records as Record<string, Raw>).forEach(([id, r]) => {
    records[id] = { status: r.status as Status, method: r.method as Method, at: ms(r.at)!, edited: r.edited }
  })
  return { id: raw.id, openedAt: ms(raw.opened_at)!, closedAt: ms(raw.closed_at), records }
}

const mapCourse = (r: Raw): CourseSummary => ({
  id: r.id, code: r.code, title: r.title, room: r.room ?? '', schedule: r.schedule ?? '',
  joinCode: r.join_code, students: r.students, teacher: r.teacher, openSession: r.open_session,
})

export const b1id = {
  courses: async (): Promise<ApiResult<CourseSummary[]>> => {
    const r = await call<Raw>('GET', '/courses')
    return r.ok ? { ok: true, data: (r.data.courses as Raw[]).map(mapCourse) } : r
  },
  course: async (id: string): Promise<ApiResult<CourseDetail>> => {
    const r = await call<Raw>('GET', `/courses/${id}`)
    if (!r.ok) return r
    const d = r.data
    return {
      ok: true,
      data: {
        id: d.id, code: d.code, title: d.title, room: d.room ?? '', schedule: d.schedule ?? '', joinCode: d.join_code,
        lateAfterMinutes: d.late_after_minutes, sessions: (d.sessions as Raw[]).map(mapSession),
        students: ((d.students ?? []) as Raw[]).map(s => ({ userId: s.user_id, name: s.name, studentId: s.student_id, program: s.program, palm: s.palm, face: s.face })),
      },
    }
  },
  createCourse: (body: { code: string; title: string; room: string; schedule: string }) => call<{ id: string; join_code: string }>('POST', '/courses', body),
  deleteCourse: (id: string) => call<unknown>('DELETE', `/courses/${id}`),
  join: (joinCode: string) => call<{ id: string; code: string; title: string }>('POST', '/courses/join', { join_code: joinCode }),
  leave: (id: string) => call<unknown>('DELETE', `/courses/${id}/enrollment`),
  removeStudent: (courseId: string, userId: string) => call<unknown>('DELETE', `/courses/${courseId}/students/${userId}`),
  openSession: (courseId: string) => call<{ id: string }>('POST', `/courses/${courseId}/sessions`),
  closeSession: (sessionId: string) => call<unknown>('POST', `/sessions/${sessionId}/close`),
  checkIn: (sessionId: string, userId: string, method: 'palm' | 'face') =>
    call<{ kind: 'ok' | 'already' | 'closed' | 'not-enrolled'; status?: Status; at?: string }>('POST', `/sessions/${sessionId}/checkin`, { user_id: userId, method }),
  setStatus: (sessionId: string, userId: string, status: Status | null) => call<unknown>('PUT', `/sessions/${sessionId}/attendance/${userId}`, { status }),
}

/** Loads a resource, exposes reload(), and optionally polls so a teacher's roster and a student's status stay live. */
export function useResource<T>(load: () => Promise<ApiResult<T>>, key: string, pollMs = 0) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const loadRef = useRef(load)
  useEffect(() => { loadRef.current = load })
  const reload = useCallback(async () => {
    const result = await loadRef.current()
    if (result.ok) { setData(result.data); setError('') } else setError(result.code)
    setLoading(false)
  }, [key])
  useEffect(() => {
    void reload()
    if (!pollMs) return
    const timer = setInterval(() => { if (!document.hidden) void reload() }, pollMs)
    return () => clearInterval(timer)
  }, [reload, pollMs])
  return { data, error, loading, reload }
}
