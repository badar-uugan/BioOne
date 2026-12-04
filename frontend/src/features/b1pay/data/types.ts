export type Modality = 'palm' | 'face'

/** Server-side payment session (backend/app/pay.py). The browser only displays it: it never decides who paid. */
export type PaySession = {
  session_id: string
  status: 'created' | 'palm_identified' | 'verified' | 'processing' | 'paid' | 'failed' | 'cancelled' | 'expired'
  amount: number
  currency: string
  merchant: string
  terminal_id: string
  palm_ok: boolean
  face_ok: boolean
  customer: string | null // masked name, only after the palm step identified someone
  expires_at: number // epoch seconds
  failure_reason: string | null
  pin_required: boolean // amount at or above the server's PIN threshold
}

export type StepResult =
  | { matched: true; score: number; gallery_size?: number; session: PaySession }
  | { matched: false; reason: string; score: number | null; gallery_size?: number; session: PaySession | null }

export type PaymentResult =
  | { status: 'paid'; transaction_id: string; amount: number; customer: string; balance_after: number; duplicate: boolean }
  | { status: 'failed'; reason: string; attempts_left?: number }

export type HistoryRow = { id: string; amount: number; customer: string; created_at: number }

export type WalletTx = {
  id: string; kind: 'payment' | 'topup'; amount: number; balance_after: number
  terminal_id: string | null; created_at: number
}
export type WalletView = { balance: number; currency: string; demo: boolean; pin_set: boolean; pin_threshold: number; transactions: WalletTx[] }

export class ApiError extends Error {
  status: number
  reason: string
  constructor(status: number, reason: string) {
    super(reason)
    this.status = status
    this.reason = reason
  }
}

export const MERCHANT = 'Campus café'
