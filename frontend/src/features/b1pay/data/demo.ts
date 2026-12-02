// In-browser B1Pay demo, used when the FastAPI backend is not reachable (e.g. on Vercel).
// Mirrors the server rules: payment intent with TTL, a match never debits by itself,
// short-lived identify token, PIN step-up, idempotent confirm, append-only ledger.
// Customers are the BioOne demo accounts that chose B1Pay. Fictional money only.
import { useSyncExternalStore } from 'react'
import { demoAccountsNow, type Account } from './accounts'
import { readServiceProfiles } from '../../account/serviceProfiles'
import { sha256 } from '../../../shared/backend'
import {
  MERCHANT, STEP_UP_THRESHOLD,
  type Customer, type HistoryRow, type IdentifyResult, type Intent, type Modality, type PayClient, type PaymentResult, type WalletView,
} from './types'

type DemoWallet = { userId: string; balance: number; pinHash: string | null }
type DemoIntent = {
  id: string; amount: number; status: 'pending' | 'identified' | 'paid' | 'cancelled' | 'failed'
  expiresAt: number; userId?: string; modality?: Modality; tokenHash?: string; tokenExpiresAt?: number; attempts: number
}
type DemoTx = {
  id: string; userId: string; kind: 'payment' | 'topup'; amount: number; balanceAfter: number
  modality: Modality | null; terminal: string | null; createdAt: number
}
type Stored = { body: PaymentResult; hash: string }
type State = {
  version: 2; wallets: DemoWallet[]; intents: DemoIntent[]; txs: DemoTx[]; idem: Record<string, Stored>
  people?: Record<string, string> // masked names of real (backend) customers seen at this terminal
}

const storageKey = 'bioone.b1pay.demo.v2'
const TERMINAL = 'pos_campus_cafe'
const INTENT_TTL = 120_000
const IDENTIFY_TTL = 60_000
const STARTING_BALANCE = 50_000 // GUESS, same as backend B1PAY_DEMO_STARTING_BALANCE
const DEMO_PIN_HASH = '03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4' // sha256("1234")
const SEEDED: Record<string, { balance: number; pinHash: string | null }> = {
  'demo-bat': { balance: 50_000, pinHash: DEMO_PIN_HASH },
  'demo-saraa': { balance: 120_000, pinHash: DEMO_PIN_HASH },
  'demo-temuulen': { balance: 3_000, pinHash: null },
}
const listeners = new Set<() => void>()

const fresh = (): State => ({ version: 2, wallets: [], intents: [], txs: [], idem: {} })

function load(): State {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<State>
      if (parsed?.version === 2 && Array.isArray(parsed.wallets)) return parsed as State
    }
  } catch {
    // Unavailable or corrupt storage falls back to a fresh demo.
  }
  return fresh()
}

let state = load()

function commit(next: State) {
  state = next
  try { localStorage.setItem(storageKey, JSON.stringify(next)) } catch { /* private mode: memory only */ }
  listeners.forEach(fn => fn())
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', event => {
    if (event.key === storageKey) { state = load(); listeners.forEach(fn => fn()) }
  })
}

const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
export const useDemoPayState = () => useSyncExternalStore(subscribe, () => state)
export function resetPayDemo() { commit(fresh()) }

export function maskName(name: string) {
  const parts = name.trim().split(/\s+/)
  const last = parts[parts.length - 1] ?? ''
  return `${parts.length > 1 ? `${parts[0][0]}. ` : ''}${last.slice(0, 3)}***`
}

const wait = (ms: number) => new Promise(r => setTimeout(r, ms))
const newId = (prefix: string) => `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`
const payMembers = (): Account[] => demoAccountsNow().filter(a => a.services.includes('b1pay'))

/** Wallets are created lazily for B1Pay members, like the backend does. */
function walletFor(userId: string): DemoWallet {
  const existing = state.wallets.find(w => w.userId === userId)
  if (existing) return existing
  const seeded = SEEDED[userId]
  // Real accounts from /register keep their wallet PIN hash in the browser (account/serviceProfiles.ts).
  const pinHash = seeded ? seeded.pinHash : readServiceProfiles()[userId]?.b1pay?.pinHash ?? null
  const wallet = { userId, balance: seeded?.balance ?? STARTING_BALANCE, pinHash }
  commit({
    ...state,
    wallets: [...state.wallets, wallet],
    txs: [...state.txs, { id: newId('tx'), userId, kind: 'topup', amount: wallet.balance, balanceAfter: wallet.balance, modality: null, terminal: null, createdAt: Date.now() }],
  })
  return wallet
}

function updateWallet(userId: string, patch: Partial<DemoWallet>, tx?: DemoTx, intentPatch?: { id: string; patch: Partial<DemoIntent> }) {
  walletFor(userId)
  commit({
    ...state,
    wallets: state.wallets.map(w => (w.userId === userId ? { ...w, ...patch } : w)),
    txs: tx ? [...state.txs, tx] : state.txs,
    intents: intentPatch ? state.intents.map(i => (i.id === intentPatch.id ? { ...i, ...intentPatch.patch } : i)) : state.intents,
  })
}

const patchIntent = (id: string, patch: Partial<DemoIntent>) =>
  commit({ ...state, intents: state.intents.map(i => (i.id === id ? { ...i, ...patch } : i)) })

// ---- Signed-in customer (dashboard) ----

export const ensureDemoWallet = (userId: string) => { walletFor(userId) }

/** Read-only (safe during render). Call ensureDemoWallet in an effect first. */
export function demoWalletView(userId: string): WalletView | null {
  const wallet = state.wallets.find(w => w.userId === userId)
  if (!wallet) return null
  return {
    balance: wallet.balance,
    pin_set: Boolean(wallet.pinHash),
    transactions: state.txs
      .filter(t => t.userId === userId)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map(t => ({ id: t.id, kind: t.kind, amount: t.amount, balance_after: t.balanceAfter, terminal_id: t.terminal, modality: t.modality, created_at: t.createdAt / 1000 })),
  }
}

export function demoTopUp(userId: string, amount: number) {
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 500_000) return
  const balance = walletFor(userId).balance + amount
  updateWallet(userId, { balance }, { id: newId('tx'), userId, kind: 'topup', amount, balanceAfter: balance, modality: null, terminal: null, createdAt: Date.now() })
}

export async function demoSetPin(userId: string, pin: string) {
  if (!/^\d{4,6}$/.test(pin)) return false
  updateWallet(userId, { pinHash: await sha256(pin) })
  return true
}

// ---- POS ----

/**
 * A REAL palm match from the backend (/api/biometric/palm/identify) attaches that user to the intent.
 * Same checks as identify(); only the "who is it" answer comes from the recognition model.
 */
export async function attachRealMatch(intentId: string, match: { userId: string; displayName: string; score: number }, modality: Modality): Promise<IdentifyResult> {
  const intent = state.intents.find(i => i.id === intentId)
  if (!intent || !['pending', 'identified'].includes(intent.status) || intent.expiresAt < Date.now()) {
    return { matched: false, reason: 'intent_not_open', simulated: false }
  }
  walletFor(match.userId)
  commit({ ...state, people: { ...state.people, [match.userId]: match.displayName } })
  const token = crypto.randomUUID()
  patchIntent(intentId, { status: 'identified', userId: match.userId, modality, tokenHash: await sha256(token), tokenExpiresAt: Date.now() + IDENTIFY_TTL })
  return { matched: true, customer: match.displayName, score: match.score, identify_token: token, pin_required: intent.amount > STEP_UP_THRESHOLD, simulated: false }
}

export function countAttempt(intentId: string): 'ok' | 'intent_not_open' | 'too_many_attempts' {
  const intent = state.intents.find(i => i.id === intentId)
  if (!intent || !['pending', 'identified'].includes(intent.status) || intent.expiresAt < Date.now()) return 'intent_not_open'
  if (intent.attempts >= 5) return 'too_many_attempts'
  patchIntent(intentId, { attempts: intent.attempts + 1 })
  return 'ok'
}

const fail = (reason: string): PaymentResult => ({ status: 'failed', reason })

async function executePayment(intentId: string, token: string, pin?: string): Promise<PaymentResult> {
  const intent = state.intents.find(i => i.id === intentId)
  const now = Date.now()
  if (!intent) return fail('intent_not_found')
  if (intent.status === 'paid') return fail('already_paid')
  if (intent.status !== 'identified' || intent.expiresAt < now) return fail('intent_not_open')
  if (!intent.tokenHash || (intent.tokenExpiresAt ?? 0) < now || intent.tokenHash !== await sha256(token)) return fail('identification_expired')
  // Demo accounts with B1Pay, or real users the backend matched within B1Pay members only.
  const demoAccount = payMembers().find(a => a.id === intent.userId)
  const realName = intent.userId ? state.people?.[intent.userId] : undefined
  if (!intent.userId || (!demoAccount && !realName)) return fail('not_a_b1pay_member')
  const account = { id: intent.userId, masked: demoAccount ? maskName(demoAccount.name) : realName! }
  const wallet = walletFor(account.id)
  if (intent.amount > STEP_UP_THRESHOLD) {
    if (!wallet.pinHash) return fail('pin_not_set')
    if (!pin || wallet.pinHash !== await sha256(pin)) return fail('pin_required')
  }
  if (wallet.balance < intent.amount) {
    patchIntent(intentId, { status: 'failed' })
    return fail('insufficient_balance')
  }
  const balance = wallet.balance - intent.amount
  const tx: DemoTx = { id: newId('tx'), userId: account.id, kind: 'payment', amount: -intent.amount, balanceAfter: balance, modality: intent.modality ?? null, terminal: TERMINAL, createdAt: now }
  updateWallet(account.id, { balance }, tx, { id: intentId, patch: { status: 'paid', tokenHash: undefined } })
  return { status: 'paid', transaction_id: tx.id, amount: intent.amount, customer: account.masked, balance_after: balance, simulated: !realName }
}

let confirmQueue: Promise<unknown> = Promise.resolve() // serialise confirms like a DB row lock

export const demoClient: PayClient = {
  mode: 'demo',
  async createIntent(amount) {
    await wait(250)
    const intent: DemoIntent = { id: newId('pi'), amount, status: 'pending', expiresAt: Date.now() + INTENT_TTL, attempts: 0 }
    commit({ ...state, intents: [...state.intents.slice(-30), intent] })
    return { intent_id: intent.id, merchant: MERCHANT, amount, expires_at: intent.expiresAt / 1000 } satisfies Intent
  },
  async identify(intentId, frame, modality, subject) {
    await wait(700 + Math.random() * 400) // feels like inference; real latency is measured in ai-engine
    const intent = state.intents.find(i => i.id === intentId)
    if (!intent || !['pending', 'identified'].includes(intent.status) || intent.expiresAt < Date.now()) {
      return { matched: false, reason: 'intent_not_open', simulated: true }
    }
    if (intent.attempts >= 5) return { matched: false, reason: 'too_many_attempts', simulated: true }
    patchIntent(intentId, { attempts: intent.attempts + 1 })
    if (frame.size < 1_000) return { matched: false, reason: 'image_too_small', simulated: true }
    // Only B1Pay members are searched (scoped 1:N). Enrollment is simulated: every member is "enrolled".
    const account = payMembers().find(a => a.id === subject)
    if (!account) return { matched: false, reason: 'no_match', simulated: true }
    const token = crypto.randomUUID()
    patchIntent(intentId, { status: 'identified', userId: account.id, modality, tokenHash: await sha256(token), tokenExpiresAt: Date.now() + IDENTIFY_TTL })
    const result: IdentifyResult = {
      matched: true, customer: maskName(account.name), score: 0.9 + Math.random() * 0.08,
      identify_token: token, pin_required: intent.amount > STEP_UP_THRESHOLD, simulated: true,
    }
    return result
  },
  confirm(intentId, token, key, pin) {
    const run = async (): Promise<PaymentResult> => {
      await wait(500)
      const scoped = `${TERMINAL}:${key}`
      const hash = await sha256(`${intentId}|${token}|${pin ?? ''}`)
      const prior = state.idem[scoped]
      if (prior) return prior.hash === hash ? prior.body : fail('idempotency_key_reused')
      const body = await executePayment(intentId, token, pin)
      commit({ ...state, idem: { ...state.idem, [scoped]: { body, hash } } })
      return body
    }
    const result = confirmQueue.then(run, run)
    confirmQueue = result.catch(() => undefined)
    return result
  },
  async cancel(intentId) {
    const intent = state.intents.find(i => i.id === intentId)
    if (intent && ['pending', 'identified'].includes(intent.status)) patchIntent(intentId, { status: 'cancelled', tokenHash: undefined })
  },
  async terminalHistory() {
    const names = new Map(demoAccountsNow().map(a => [a.id, maskName(a.name)]))
    return state.txs
      .filter(t => t.terminal === TERMINAL)
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 20)
      .map(t => ({ id: t.id, amount: -t.amount, modality: t.modality, customer: names.get(t.userId) ?? state.people?.[t.userId] ?? '?', created_at: t.createdAt / 1000 }) satisfies HistoryRow)
  },
  async customers() {
    return payMembers().map(a => ({ id: a.id, display_name: maskName(a.name), balance: walletFor(a.id).balance }) satisfies Customer)
  },
}
