// Real face recognition through the BioOne backend (backend/app/face.py, /api/* via the Vite proxy).
// FaceCapture (MediaPipe) aligns 112x112 RGB face crops in the browser; only those crops are sent.
import type { PalmIdentify } from './realPalm'

export type FaceIdentify = PalmIdentify

export async function identifyFace(samples: string[]): Promise<FaceIdentify> {
  let response: Response
  try {
    response = await fetch('/api/biometric/face/identify', {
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
