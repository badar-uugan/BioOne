export type Modality = 'palm' | 'face'

/** Server-side payment session (backend/app/pay.py). The browser only displays it: it never decides who paid. */
export type PaySession = {
  session_id: string
  status: 'created' | 'palm_identified' | 'verified' | 'processing' | 'paid' | 'failed' | 'cancelled' | 'expired'
  amount: number
  currency: string
  merchant: string // display name, snapshotted by the server when the checkout started
  merchant_id: string | null
  merchant_category: string | null
  terminal_id: string
  palm_ok: boolean
  face_ok: boolean
  customer: string | null // full name, only after a palm or face scan identified someone
  expires_at: number // epoch seconds
  failure_reason: string | null
  pin_required: boolean // the server's decision (amount threshold or recent small payments adding up)
}

export type StepResult =
  | { matched: true; modality?: Modality; score: number; gallery_size?: number; session: PaySession }
  | { matched: false; reason: string; score: number | null; gallery_size?: number; session: PaySession | null }

export type PaymentResult =
  | {
      status: 'paid'; transaction_id: string; amount: number; customer: string; merchant: string
      merchant_category: string | null; pin_verified: boolean; method: Modality; balance_after: number; duplicate: boolean
    }
  | { status: 'failed'; reason: string; attempts_left?: number; locked_seconds?: number }

export type HistoryRow = { id: string; amount: number; customer: string; merchant: string | null; created_at: number }

// --- Merchants (demo only, served by /api/payments/config) ---
export type MerchantCategory = 'coffee' | 'grocery' | 'restaurant' | 'retail' | 'service' | 'other'
export type Merchant = { id: string; slug: string; name: string; category: MerchantCategory; logo_url: string | null }
export type PosConfig = { pin_threshold: number; max_amount: number; categories: MerchantCategory[]; merchants: Merchant[] }
/** What the terminal sends when it starts a checkout: only the merchant id, the server knows the name and category. */
export type MerchantChoice = { merchantId: string }

// --- Customer wallet (/api/wallet) ---
export type Verification = { method: string | null; palm: boolean; face: boolean; pin: boolean }
export type WalletTx = {
  id: string; type: 'payment' | 'topup'; amount: number; balance_after: number
  merchant: { id: string | null; name: string; category: MerchantCategory | null } | null
  status: 'completed' | 'failed' | 'cancelled'; created_at: number; completed_at: number | null; verification: Verification
}
export type BiometricState = { enrolled: boolean; updated_at: number | null }
export type SecurityView = {
  pin_set: boolean; biometric_payment_enabled: boolean; locked_until: number | null; pin_threshold: number
  updated_at: number | null; biometrics: { palm: BiometricState; face: BiometricState }
}
export type WalletView = {
  balance: number; currency: string; demo: boolean; month_income: number; month_expense: number
  security: SecurityView; transactions: WalletTx[]
}
export type FinanceGroup = 'food' | 'retail' | 'coffee' | 'service' | 'other'
export type FinanceView = {
  spent_today: number; spent_week: number; spent_month: number; income_month: number; income_total: number; expense_total: number
  daily: { day: string; spent: number }[]; categories: { group: FinanceGroup; spent: number; count: number }[]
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
