import { useCallback, useEffect, useState } from 'react'
import { loadCourse } from './store'

// Enrollment requests (backend: /api/b1attend/requests, b1attend.enroll_requests).
export type RequestStatus = 'pending' | 'approved' | 'rejected'
export type MyRequest = { id: string; course_id: string; status: RequestStatus; created_at: number; decided_at: number | null }
export type PendingRequest = MyRequest & { full_name: string; student_id: string | null; program: string | null; university: string | null }

type Result<T> = { ok: true; data: T } | { ok: false; code: string }

async function call<T>(path: string, init?: RequestInit): Promise<Result<T>> {
  let response: Response
  try {
    response = await fetch(`/api/b1attend${path}`, { credentials: 'same-origin', ...init, headers: init?.body ? { 'Content-Type': 'application/json' } : undefined })
  } catch {
    return { ok: false, code: 'network' }
  }
  const body = await response.json().catch(() => ({}))
  if (!response.ok) return { ok: false, code: response.status === 401 ? 'login_required' : typeof body.detail === 'string' ? body.detail : 'network' }
  return { ok: true, data: body as T }
}

export const sendRequest = (courseId: string) => call<MyRequest>('/requests', { method: 'POST', body: JSON.stringify({ course_id: courseId }) })

/** The signed-in student's requests, refreshed on a timer so an approval shows up without reloading. */
export function useMyRequests(enabled: boolean, everyMs = 6000) {
  const [requests, setRequests] = useState<MyRequest[]>([])
  const refresh = useCallback(async () => {
    const result = await call<{ requests: MyRequest[] }>('/requests/mine')
    if (result.ok) setRequests(result.data.requests)
  }, [])
  useEffect(() => {
    if (!enabled) return
    const first = setTimeout(() => void refresh(), 0)
    const timer = setInterval(() => { if (!document.hidden) void refresh() }, everyMs)
    return () => { clearTimeout(first); clearInterval(timer) }
  }, [enabled, everyMs, refresh])
  return { requests, refresh }
}

/** Teacher: pending requests for these classes. */
export function usePendingRequests(courseIds: string[], everyMs = 5000) {
  const key = courseIds.join(',')
  const [byCourse, setByCourse] = useState<Record<string, PendingRequest[]>>({})
  const refresh = useCallback(async () => {
    const ids = key ? key.split(',') : []
    const entries = await Promise.all(ids.map(async id => {
      const result = await call<{ requests: PendingRequest[] }>(`/courses/${id}/requests`)
      return [id, result.ok ? result.data.requests : []] as const
    }))
    setByCourse(Object.fromEntries(entries))
  }, [key])
  useEffect(() => {
    const first = setTimeout(() => void refresh(), 0)
    const timer = setInterval(() => { if (!document.hidden) void refresh() }, everyMs)
    return () => { clearTimeout(first); clearInterval(timer) }
  }, [refresh, everyMs])
  return { byCourse, refresh }
}

export type Candidate = { user_id: string; full_name: string; student_id: string; program: string; enrolled: ('palm' | 'face')[] }

/** Registered B1Attend students of the class's university who are not on its roster yet (one tap to add). */
export async function fetchCandidates(courseId: string, q = ''): Promise<Candidate[]> {
  const result = await call<{ students: Candidate[] }>(`/courses/${courseId}/candidates?q=${encodeURIComponent(q)}`)
  return result.ok ? result.data.students : []
}

export async function decideRequest(request: PendingRequest, approve: boolean): Promise<boolean> {
  const result = await call<unknown>(`/requests/${request.id}/decide`, { method: 'POST', body: JSON.stringify({ approve }) })
  if (result.ok && approve) await loadCourse(request.course_id) // the student is now on the roster
  return result.ok
}
