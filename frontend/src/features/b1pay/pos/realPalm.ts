// Real palm recognition through the BioOne backend (backend/app/api.py, /api/* via the Vite proxy).
// PalmCapture (MediaPipe) crops 96x96 grayscale palm ROIs in the browser; only those crops are sent.
export type PalmIdentify =
  | { matched: true; userId: string; displayName: string; score: number; gallerySize: number }
  | { matched: false; reason: string; score: number | null; gallerySize: number }

/** True when the backend answers and its database is up. Cached for the page's life. */
let available: Promise<boolean> | null = null
export function palmBackendAvailable(): Promise<boolean> {
  available ??= fetch('/api/health', { signal: AbortSignal.timeout(1500) })
    .then(r => (r.ok ? r.json() : null))
    .then(body => body?.database === 'ok')
    .catch(() => false)
  return available
}

export async function identifyPalm(samples: string[]): Promise<PalmIdentify> {
  let response: Response
  try {
    response = await fetch('/api/biometric/palm/identify', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ samples, service: 'b1pay' }),
    })
  } catch {
    return { matched: false, reason: 'network', score: null, gallerySize: 0 }
  }
  const body = await response.json().catch(() => ({}))
  if (!response.ok) return { matched: false, reason: typeof body.detail === 'string' ? body.detail : 'network', score: null, gallerySize: 0 }
  return body.matched
    ? { matched: true, userId: body.user_id, displayName: body.display_name, score: body.score, gallerySize: body.gallery_size }
    : { matched: false, reason: 'no_match', score: body.score ?? null, gallerySize: body.gallery_size }
}
