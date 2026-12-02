export type Modality = 'palm' | 'face'
export type Mode = 'api' | 'demo'

export type Intent = { intent_id: string; merchant: string; amount: number; expires_at: number }
export type IdentifyResult =
  | { matched: true; customer: string; score: number; identify_token: string; pin_required: boolean; simulated: boolean }
  | { matched: false; reason: string; simulated: boolean }
export type PaymentResult =
  | { status: 'paid'; transaction_id: string; amount: number; customer: string; balance_after: number; simulated: boolean }
  | { status: 'failed'; reason: string }
export type HistoryRow = { id: string; amount: number; modality: Modality | null; customer: string; created_at: number }
export type Customer = { id: string; display_name: string; balance: number }

export type WalletTx = {
  id: string; kind: 'payment' | 'topup'; amount: number; balance_after: number
  terminal_id: string | null; modality: Modality | null; created_at: number
}
export type WalletView = { balance: number; pin_set: boolean; transactions: WalletTx[] }

/** One interface, two implementations: the FastAPI backend, or the in-browser demo. */
export interface PayClient {
  mode: Mode
  createIntent(amount: number): Promise<Intent>
  identify(intentId: string, frame: Blob, modality: Modality, subject: string | null): Promise<IdentifyResult>
  confirm(intentId: string, token: string, idempotencyKey: string, pin?: string): Promise<PaymentResult>
  cancel(intentId: string): Promise<void>
  terminalHistory(): Promise<HistoryRow[]>
  customers(): Promise<Customer[]>
}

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
export const STEP_UP_THRESHOLD = 100_000 // ₮, GUESS: team has not agreed the limit
