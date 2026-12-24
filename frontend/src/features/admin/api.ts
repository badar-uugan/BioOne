// Client for backend/app/admin.py. The session cookie (HttpOnly) is set by /api/admin/login; nothing is kept in JS.
import { useCallback, useEffect, useState } from 'react'

export type Result<T> = { ok: true; data: T } | { ok: false; status: number; code: string }

export async function call<T>(method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<Result<T>> {
  try {
    const response = await fetch(`/api/admin${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
    })
    const json = await response.json().catch(() => ({}))
    if (response.ok) return { ok: true, data: json as T }
    const detail = (json as { detail?: unknown }).detail
    return { ok: false, status: response.status, code: typeof detail === 'string' ? detail : response.status === 422 ? 'invalid_input' : 'error' }
  } catch {
    return { ok: false, status: 0, code: 'network' }
  }
}

/** GET with reload. `path` null skips the request. */
export function useFetch<T>(path: string | null) {
  const [state, setState] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: path !== null })
  const [version, setVersion] = useState(0)
  useEffect(() => {
    if (path === null) return
    let stale = false
    void call<T>('GET', path).then(result => {
      if (!stale) setState(result.ok ? { data: result.data, loading: false } : { error: result.code, loading: false })
    })
    return () => { stale = true }
  }, [path, version])
  const reload = useCallback(() => setVersion(v => v + 1), [])
  return { ...state, reload }
}

export type Me = { id: string; full_name: string; username: string; role: 'admin' }
export type Overview = {
  users: number; suspended: number; admins: number; palm: number; face: number; pay: number; attend: number; events_24h: number; failures_24h: number
  users_7d: number; users_prev_7d: number; checks_7d: number; checks_ok_7d: number; checks_prev_7d: number; checks_ok_prev_7d: number
}
export type SeriesDay = { day: string; ok: number; failed: number; signups: number }
export type UserRow = {
  id: string; full_name: string; username: string; email: string | null; phone: string | null; status: 'pending' | 'active' | 'suspended'
  role: 'user' | 'admin'; created_at: string; services: string[]; university: string | null; student_id: string | null
  palm_enrolled: boolean; face_enrolled: boolean
}
export type University = 'num' | 'ufe' | 'muls' | 'must'
export type UserDetail = {
  id: string; full_name: string; username: string; email: string | null; phone: string | null; status: UserRow['status']; role: UserRow['role']
  created_at: string; services: string[]
  student: { university: University; student_id: string; program: string } | null
  templates: { modality: 'palm' | 'face'; model: string; version: string; quality: number | null; enrolled_at: string; best_of_samples: boolean }[]
  consents: { service: string; modality: string; status: string; at: string }[]
  events: EventRow[]
}
export type EventRow = { id?: number; event: string; outcome: 'success' | 'failure'; detail: Record<string, unknown>; at: string; username?: string | null; full_name?: string | null }
export type PalmScores = {
  success: { n: number; min?: number; median?: number; max?: number }
  failure: { n: number; min?: number; median?: number; max?: number }
  scores: { outcome: 'success' | 'failure'; score: number }[]
}
export type Thresholds = {
  overrides: { palm_verify_threshold?: number; palm_identify_threshold?: number }
  effective: { mean: [number, number]; best_of_samples: [number, number] }
  defaults: { mean: [number, number]; best_of_samples: [number, number] }
}
