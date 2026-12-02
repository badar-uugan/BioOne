// Which backend the demo talks to. With VITE_API_URL set and /health answering, the
// FastAPI backend is used; otherwise every feature falls back to its in-browser demo
// (e.g. on Vercel, where no backend runs). Decided once per page load.
export const API_URL: string | undefined = import.meta.env.VITE_API_URL || undefined

type Info = { mode: 'api' | 'demo'; simulated: boolean }
let decision: Promise<Info> | null = null

/** simulated = the backend runs the stub engine (no real model), see backend /health. */
export function backendInfo(): Promise<Info> {
  decision ??= (async (): Promise<Info> => {
    if (!API_URL) return { mode: 'demo', simulated: true }
    try {
      const res = await fetch(`${API_URL}/health`, { signal: AbortSignal.timeout(1500) })
      if (!res.ok) return { mode: 'demo', simulated: true }
      const body = await res.json().catch(() => ({}))
      return { mode: 'api', simulated: body?.simulated !== false }
    } catch {
      return { mode: 'demo', simulated: true }
    }
  })()
  return decision
}

export const backendMode = () => backendInfo().then(info => info.mode)

export async function sha256(text: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('')
}
