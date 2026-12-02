// Client for backend/app/routers/b1pay.py (prefix /b1pay/pos).
// The terminal key is a DEMO value: anything in a Vite bundle is public.
import { API_URL } from '../../../shared/backend'
import { ApiError, type Customer, type HistoryRow, type IdentifyResult, type Intent, type Modality, type PayClient, type PaymentResult, type WalletView } from './types'

const TERMINAL_ID = import.meta.env.VITE_B1PAY_TERMINAL_ID ?? 'pos_campus_cafe'
const TERMINAL_KEY = import.meta.env.VITE_B1PAY_TERMINAL_KEY ?? 'change-me-terminal-key'

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set('X-Terminal-Key', TERMINAL_KEY)
  if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json')
  const res = await fetch(`${API_URL}${path}`, { ...init, headers })
  const body = await res.json().catch(() => ({}))
  // identify answers {matched:false} with 200/422; confirm stores failures as {status:'failed'}
  if (res.ok || (body && ('matched' in body || 'status' in body))) return body as T
  throw new ApiError(res.status, typeof body?.detail === 'string' ? body.detail : `http_${res.status}`)
}

export const apiClient: PayClient = {
  mode: 'api',
  createIntent: amount =>
    call<Intent>('/b1pay/pos/intents', { method: 'POST', body: JSON.stringify({ terminal_id: TERMINAL_ID, amount }) }),
  identify(intentId, frame, modality: Modality, subject) {
    const form = new FormData()
    form.set('terminal_id', TERMINAL_ID)
    form.set('modality', modality)
    form.set('image', frame, 'frame.jpg')
    if (subject) form.set('simulate_subject', subject)
    return call<IdentifyResult>(`/b1pay/pos/intents/${intentId}/identify`, { method: 'POST', body: form })
  },
  async confirm(intentId, token, idempotencyKey, pin) {
    const init = {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify({ terminal_id: TERMINAL_ID, identify_token: token, pin: pin || null }),
    }
    // Network failures retry with the SAME key, so a lost response can never debit twice.
    for (let attempt = 0; ; attempt++) {
      try {
        return await call<PaymentResult>(`/b1pay/pos/intents/${intentId}/confirm`, init)
      } catch (error) {
        if (error instanceof ApiError || attempt >= 2) throw error
        await new Promise(r => setTimeout(r, 400 * (attempt + 1)))
      }
    }
  },
  async cancel(intentId) {
    await call(`/b1pay/pos/intents/${intentId}/cancel`, { method: 'POST', body: JSON.stringify({ terminal_id: TERMINAL_ID }) })
  },
  terminalHistory: () => call<HistoryRow[]>(`/b1pay/pos/terminals/${TERMINAL_ID}/transactions`),
  customers: () => call<Customer[]>('/b1pay/pos/demo/subjects'),
}

// ---- Signed-in customer wallet (Bearer token from /auth/login) ----

async function authed<T>(token: string, path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
  })
  if (!res.ok) throw new ApiError(res.status, `http_${res.status}`)
  return res.status === 204 ? (undefined as T) : res.json()
}

export const apiWallet = {
  get: (token: string) => authed<WalletView>(token, '/b1pay/wallet'),
  topUp: (token: string, amount: number) => authed(token, '/b1pay/wallet/topup', { method: 'POST', body: JSON.stringify({ amount }) }),
  setPin: (token: string, pin: string) => authed(token, '/b1pay/wallet/pin', { method: 'POST', body: JSON.stringify({ pin }) }),
}
