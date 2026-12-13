import type { Level, Pass, Entry, Reason } from './store'

export type GateVerdict = { decision: 'granted' | 'denied'; reason?: Reason; pass?: Pass; entry: Entry; gallery_size?: number; holders?: number }
export type GateResult = { ok: true; verdict: GateVerdict } | { ok: false; error: string }

async function post(path: string, body: unknown): Promise<GateResult> {
  let res: Response
  try {
    res = await fetch(path, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  } catch { return { ok: false, error: 'network' } }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) return { ok: false, error: typeof data.detail === 'string' ? data.detail : `http_${res.status}` }
  return { ok: true, verdict: { ...data, reason: data.reason ?? undefined, pass: data.pass ?? undefined } }
}

/** A palm or face crop at the gate. The server builds the search list itself (holders of a pass for this event), checks the pass and logs the entry. */
export const gateIdentify = (eventId: string, gate: Level, modality: 'palm' | 'face', samples: string[]) =>
  post('/api/b1pass/gate/identify', { event_id: eventId, gate, modality, samples })

/** Manual verification: the operator checked the visitor's ID and picked the pass. Needs a signed-in account; logged as `manual`. */
export const gateManual = (eventId: string, gate: Level, passId: string) =>
  post('/api/b1pass/gate/manual', { event_id: eventId, gate, pass_id: passId })

export async function gateHolders(eventId: string): Promise<Pass[]> {
  try {
    const res = await fetch(`/api/b1pass/gate/${eventId}/holders`, { credentials: 'same-origin' })
    return res.ok ? (await res.json()).passes : []
  } catch { return [] }
}
