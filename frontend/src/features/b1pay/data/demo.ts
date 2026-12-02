// In-browser B1Pay demo. Used when the FastAPI backend is not reachable (e.g. on Vercel).
// Mirrors the server rules: payment intent with TTL, match never debits by itself,
// short-lived identify token, PIN step-up, idempotent confirm, append-only ledger.
// Fictional customers and money only. State lives in localStorage of this browser.
import { useSyncExternalStore } from 'react'
import {
  MERCHANT, STEP_UP_THRESHOLD,
  type Customer, type HistoryRow, type IdentifyResult, type Intent, type Modality, type PayClient, type PaymentResult,
} from './types'

type DemoCustomer = { id: string; name: string; balance: number; pinHash: string | null; enrolled: Modality[] }
type DemoIntent = {
  id: string; amount: number; status: 'pending' | 'identified' | 'paid' | 'cancelled' | 'failed'
  expiresAt: number; userId?: string; modality?: Modality; tokenHash?: string; tokenExpiresAt?: number; attempts: number
}
export type DemoTx = {
  id: string; userId: string; kind: 'payment' | 'topup'; amount: number; balanceAfter: number
  modality: Modality | null; terminal: string | null; createdAt: number
}
type Stored = { status: number; body: PaymentResult; hash: string }
type State = { version: 1; customers: DemoCustomer[]; intents: DemoIntent[]; txs: DemoTx[]; idem: Record<string, Stored> }

const storageKey = 'bioone.b1pay.demo.v1'
const TERMINAL = 'pos_campus_cafe'
const INTENT_TTL = 120_000
const IDENTIFY_TTL = 60_000
const DEMO_PIN_HASH = '03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4' // sha256("1234")
const listeners = new Set<() => void>()

function seed(): State {
  const now = Date.now()
  const customers: DemoCustomer[] = [
    { id: 'demo-bat', name: 'Бат Эрдэнэ', balance: 50_000, pinHash: DEMO_PIN_HASH, enrolled: ['palm', 'face'] },
    { id: 'demo-saraa', name: 'Сараа Болд', balance: 120_000, pinHash: DEMO_PIN_HASH, enrolled: ['palm', 'face'] },
    { id: 'demo-temuulen', name: 'Тэмүүлэн Ганбат', balance: 3_000, pinHash: null, enrolled: ['palm'] },
  ]
  return {
    version: 1,
    customers,
    intents: [],
    txs: customers.map((c, i) => ({
      id: `tx_seed_${i}`, userId: c.id, kind: 'topup', amount: c.balance, balanceAfter: c.balance,
      modality: null, terminal: null, createdAt: now - 86_400_000,
    })),
    idem: {},
  }
}

function load(): State {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<State>
      if (parsed?.version === 1 && Array.isArray(parsed.customers)) return parsed as State
    }
  } catch {
    // Unavailable or corrupt storage falls back to the seeded demo.
  }
  return seed()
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

function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

export const useDemoState = () => useSyncExternalStore(subscribe, () => state)

export function resetPayDemo() { commit(seed()) }

export async function sha256(text: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('')
}

export function maskName(name: string) {
  const parts = name.split(' ')
  const last = parts[parts.length - 1]
  return `${parts.length > 1 ? `${parts[0][0]}. ` : ''}${last.slice(0, 3)}***`
}

const wait = (ms: number) => new Promise(r => setTimeout(r, ms))
const id = (prefix: string) => `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`
const patchIntent = (intentId: string, patch: Partial<DemoIntent>) =>
  commit({ ...state, intents: state.intents.map(i => (i.id === intentId ? { ...i, ...patch } : i)) })

// ---- Customer-side actions (wallet page) ----

export function demoTopUp(userId: string, amount: number) {
  const customer = state.customers.find(c => c.id === userId)
  if (!customer || !Number.isSafeInteger(amount) || amount <= 0 || amount > 500_000) return
  const balance = customer.balance + amount
  commit({
    ...state,
    customers: state.customers.map(c => (c.id === userId ? { ...c, balance } : c)),
    txs: [...state.txs, { id: id('tx'), userId, kind: 'topup', amount, balanceAfter: balance, modality: null, terminal: null, createdAt: Date.now() }],
  })
}

export async function demoSetPin(userId: string, pin: string) {
  if (!/^\d{4,6}$/.test(pin)) return false
  const pinHash = await sha256(pin)
  commit({ ...state, customers: state.customers.map(c => (c.id === userId ? { ...c, pinHash } : c)) })
  return true
}

// ---- POS client ----

function fail(reason: string): PaymentResult { return { status: 'failed', reason } }

async function executePayment(intentId: string, token: string, pin?: string): Promise<[number, PaymentResult]> {
  const intent = state.intents.find(i => i.id === intentId)
  const now = Date.now()
  if (!intent) return [404, fail('intent_not_found')]
  if (intent.status === 'paid') return [409, fail('already_paid')]
  if (intent.status !== 'identified' || intent.expiresAt < now) return [409, fail('intent_not_open')]
  if (!intent.tokenHash || (intent.tokenExpiresAt ?? 0) < now || intent.tokenHash !== await sha256(token)) {
    return [403, fail('identification_expired')]
  }
  const customer = state.customers.find(c => c.id === intent.userId)
  if (!customer) return [403, fail('not_a_b1pay_member')]
  if (intent.amount > STEP_UP_THRESHOLD) {
    if (!customer.pinHash) return [403, fail('pin_not_set')]
    if (!pin || customer.pinHash !== await sha256(pin)) return [403, fail('pin_required')]
  }
  if (customer.balance < intent.amount) {
    patchIntent(intentId, { status: 'failed' })
    return [402, fail('insufficient_balance')]
  }
  const balance = customer.balance - intent.amount
  const tx: DemoTx = {
    id: id('tx'), userId: customer.id, kind: 'payment', amount: -intent.amount, balanceAfter: balance,
    modality: intent.modality ?? null, terminal: TERMINAL, createdAt: now,
  }
  commit({
    ...state,
    customers: state.customers.map(c => (c.id === customer.id ? { ...c, balance } : c)),
    intents: state.intents.map(i => (i.id === intentId ? { ...i, status: 'paid', tokenHash: undefined } : i)),
    txs: [...state.txs, tx],
  })
  return [200, { status: 'paid', transaction_id: tx.id, amount: intent.amount, customer: maskName(customer.name), balance_after: balance, simulated: true }]
}

let confirmQueue: Promise<unknown> = Promise.resolve() // serialise confirms like a DB row lock

export const demoClient: PayClient = {
  mode: 'demo',
  async createIntent(amount) {
    await wait(250)
    const intent: DemoIntent = { id: id('pi'), amount, status: 'pending', expiresAt: Date.now() + INTENT_TTL, attempts: 0 }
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
    const customer = state.customers.find(c => c.id === subject && c.enrolled.includes(modality))
    if (!customer) return { matched: false, reason: 'no_match', simulated: true }
    const token = crypto.randomUUID()
    patchIntent(intentId, {
      status: 'identified', userId: customer.id, modality,
      tokenHash: await sha256(token), tokenExpiresAt: Date.now() + IDENTIFY_TTL,
    })
    const result: IdentifyResult = {
      matched: true, customer: maskName(customer.name), score: 0.9 + Math.random() * 0.08,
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
      const [status, body] = await executePayment(intentId, token, pin)
      commit({ ...state, idem: { ...state.idem, [scoped]: { status, body, hash } } })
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
    return state.txs
      .filter(t => t.terminal === TERMINAL)
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 20)
      .map(t => {
        const c = state.customers.find(x => x.id === t.userId)
        return { id: t.id, amount: -t.amount, modality: t.modality, customer: maskName(c?.name ?? '?'), created_at: t.createdAt / 1000 } satisfies HistoryRow
      })
  },
  async customers() {
    return state.customers.map(c => ({ id: c.id, display_name: maskName(c.name), balance: c.balance }) satisfies Customer)
  },
}

