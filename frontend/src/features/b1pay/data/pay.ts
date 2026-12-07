// Client for backend/app/pay.py (/api/payments). Palm and face samples go to the server, which keeps every verification
// result on the payment session. The terminal key is a DEMO value: anything in a Vite bundle is public.
import { ApiError, type HistoryRow, type MerchantChoice, type PaymentResult, type PaySession, type PosConfig, type StepResult } from './types'

export const TERMINAL_ID = import.meta.env.VITE_B1PAY_TERMINAL_ID ?? 'pos_campus_cafe'
const TERMINAL_KEY = import.meta.env.VITE_B1PAY_TERMINAL_KEY ?? ''

async function call<T>(path: string, init: RequestInit = {}): Promise<{ status: number; body: T }> {
  const headers = new Headers(init.headers)
  if (TERMINAL_KEY) headers.set('X-Terminal-Key', TERMINAL_KEY)
  if (init.body) headers.set('Content-Type', 'application/json')
  let res: Response
  try {
    res = await fetch(`/api${path}`, { ...init, headers })
  } catch {
    throw new ApiError(0, 'network')
  }
  const body = await res.json().catch(() => ({}))
  return { status: res.status, body: body as T }
}

const fail = (status: number, body: unknown) =>
  new ApiError(status, typeof (body as { detail?: unknown })?.detail === 'string' ? (body as { detail: string }).detail : `http_${status}`)

const q = `terminal_id=${encodeURIComponent(TERMINAL_ID)}`

/** Step results: 200 with matched true/false, or an error code (poor_quality, no_face, session_not_open, ...). */
async function step(path: string, payload: unknown): Promise<StepResult> {
  const { status, body } = await call<StepResult & { reason?: string }>(path, { method: 'POST', body: JSON.stringify(payload) })
  if (status === 200) return body
  throw fail(status, body)
}

export const pay = {
  /** Demo merchants and the PIN threshold. Both live on the server so the limit is defined in one place. */
  async config(): Promise<PosConfig> {
    const { status, body } = await call<PosConfig>('/payments/config')
    if (status !== 200) throw fail(status, body)
    return body
  },
  async createSession(amount: number, merchant: MerchantChoice): Promise<PaySession> {
    const { status, body } = await call<PaySession>('/payments', {
      method: 'POST',
      body: JSON.stringify({ terminal_id: TERMINAL_ID, amount, merchant_id: merchant.merchantId }),
    })
    if (status !== 201) throw fail(status, body)
    return body
  },
  palm: (id: string, samples: string[]) => step(`/payments/${id}/palm?${q}`, { samples }),
  face: (id: string, sample: string) => step(`/payments/${id}/face?${q}`, { sample }),
  /** A network failure retries with the SAME key, so a lost response can never debit twice. */
  async confirm(id: string, key: string, pin?: string): Promise<PaymentResult> {
    for (let attempt = 0; ; attempt++) {
      try {
        const { status, body } = await call<PaymentResult>(`/payments/${id}/confirm`, {
          method: 'POST', headers: { 'Idempotency-Key': key }, body: JSON.stringify({ terminal_id: TERMINAL_ID, pin: pin || null }),
        })
        if (status === 200) return body
        throw fail(status, body)
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 0 || attempt >= 2) throw error
        await new Promise(resolve => setTimeout(resolve, 400 * (attempt + 1)))
      }
    }
  },
  async cancel(id: string): Promise<void> {
    await call(`/payments/${id}/cancel`, { method: 'POST', body: JSON.stringify({ terminal_id: TERMINAL_ID }) })
  },
  async recent(merchant?: MerchantChoice): Promise<HistoryRow[]> {
    const params = new URLSearchParams()
    if (merchant) params.set('merchant_id', merchant.merchantId)
    const { status, body } = await call<HistoryRow[]>(`/payments/terminal/${TERMINAL_ID}/recent?${params}`)
    if (status !== 200) throw fail(status, body)
    return body
  },
}
