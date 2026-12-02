export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; code: string }

export async function api<T>(path: string, body?: unknown): Promise<ApiResult<T>> {
  try {
    const response = await fetch(path, {
      method: body === undefined ? 'GET' : 'POST',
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
