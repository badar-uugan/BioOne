// Real palm recognition for the classroom terminal, through the BioOne backend (/api/* via the Vite proxy).
// PalmCapture (MediaPipe) crops 96x96 grayscale palm ROIs in the browser; only those crops are sent.
// `candidates` limits the 1:N search to the class roster's real accounts (backend user ids).
export type PalmIdentify =
  | { matched: true; userId: string; score: number; gallerySize: number }
  | { matched: false; reason: string; score: number | null; gallerySize: number }

let available: Promise<boolean> | null = null
/** True when the backend answers and its database is up. Cached for the page's life. */
export function palmBackendAvailable(): Promise<boolean> {
  available ??= fetch('/api/health', { signal: AbortSignal.timeout(1500) })
    .then(r => (r.ok ? r.json() : null))
    .then(body => body?.database === 'ok')
    .catch(() => false)
  return available
}

export async function identifyPalm(samples: string[], candidates: string[], modality: 'palm' | 'face' = 'palm'): Promise<PalmIdentify> {
  // Face samples are aligned 112x112 RGB crops from FaceCapture; the endpoint differs, the contract is the same.
  let response: Response
  try {
    response = await fetch(`/api/biometric/${modality}/identify`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ samples, service: 'b1attend', candidates }),
    })
  } catch {
    return { matched: false, reason: 'network', score: null, gallerySize: 0 }
  }
  const body = await response.json().catch(() => ({}))
  if (!response.ok) return { matched: false, reason: typeof body.detail === 'string' ? body.detail : 'network', score: null, gallerySize: 0 }
  return body.matched
    ? { matched: true, userId: body.user_id, score: body.score, gallerySize: body.gallery_size }
    : { matched: false, reason: 'no_match', score: body.score ?? null, gallerySize: body.gallery_size }
}
