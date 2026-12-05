import { useCallback, useEffect, useState } from 'react'
import type { Session } from './accounts'
import { ApiError, type FinanceView, type SecurityView, type WalletTx, type WalletView } from './types'

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(path, { credentials: 'same-origin' })
  if (!res.ok) throw new ApiError(res.status, 'http_' + res.status)
  return res.json()
}
async function postJson(path: string, body: unknown) {
  return fetch(path, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null)
}

/** The signed-in customer's demo wallet, read from the server ledger (/api/wallet). Fictional money. */
export function useWallet(session: Session) {
  const [view, setView] = useState<WalletView | null>(null)
  const [error, setError] = useState(false)
  const userId = session.account.id

  const load = useCallback(async () => {
    try { setView(await getJson<WalletView>('/api/wallet')); setError(false) } catch { setError(true) }
  }, [])

  // A POS payment lands on the server, so poll gently instead of keeping a copy in the browser.
  useEffect(() => {
    const first = setTimeout(() => void load(), 0)
    const timer = setInterval(() => void load(), 8000)
    return () => { clearTimeout(first); clearInterval(timer) }
  }, [load, userId])

  return {
    view, error, reload: load,
    async topUp(amount: number) {
      const res = await postJson('/api/wallet/topup', { amount })
      if (!res?.ok) throw new ApiError(res?.status ?? 0, 'topup')
      await load()
    },
    /** Set or change the 4-digit PIN; the server re-checks the account password. */
    async setPin(pin: string, password: string): Promise<'ok' | 'bad_credentials' | 'pin_too_easy' | 'network'> {
      const res = await postJson('/api/wallet/pin', { pin, password })
      if (!res) return 'network'
      if (res.ok) { await load(); return 'ok' }
      if (res.status === 401) return 'bad_credentials'
      if (res.status === 422) return 'pin_too_easy'
      return 'network'
    },
    /** Pause or resume payments by palm and face; asks for the account password again. */
    async setBiometricPayment(enabled: boolean, password: string): Promise<'ok' | 'bad_credentials' | 'network'> {
      const res = await postJson('/api/wallet/biometric-payment', { enabled, password })
      if (!res) return 'network'
      if (res.ok) { await load(); return 'ok' }
      return res.status === 401 ? 'bad_credentials' : 'network'
    },
  }
}

export type TxFilter = { type: '' | 'income' | 'expense'; q: string; from: string; to: string }

export function useTransactions(filter: TxFilter) {
  const [rows, setRows] = useState<WalletTx[] | null>(null)
  const [more, setMore] = useState(false)
  const [error, setError] = useState(false)
  const query = useCallback((offset: number) => {
    const p = new URLSearchParams({ limit: '30', offset: String(offset) })
    if (filter.type) p.set('type', filter.type)
    if (filter.q.trim()) p.set('q', filter.q.trim())
    if (filter.from) p.set('date_from', filter.from)
    if (filter.to) p.set('date_to', filter.to)
    return getJson<{ transactions: WalletTx[]; has_more: boolean }>(`/api/wallet/transactions?${p}`)
  }, [filter.type, filter.q, filter.from, filter.to])
  useEffect(() => {
    let alive = true
    const timer = setTimeout(() => { // typing in the search box waits a moment
      query(0).then(r => { if (alive) { setRows(r.transactions); setMore(r.has_more); setError(false) } }, () => { if (alive) setError(true) })
    }, 250)
    return () => { alive = false; clearTimeout(timer) }
  }, [query])
  return {
    rows, more, error,
    async loadMore() {
      const r = await query(rows?.length ?? 0)
      setRows(prev => [...(prev ?? []), ...r.transactions]); setMore(r.has_more)
    },
  }
}

export function useTransaction(id: string | undefined) {
  const [tx, setTx] = useState<WalletTx | null | undefined>(undefined)
  useEffect(() => {
    let alive = true
    getJson<WalletTx>(`/api/wallet/transactions/${id}`).then(t => { if (alive) setTx(t) }, () => { if (alive) setTx(null) })
    return () => { alive = false }
  }, [id])
  return tx
}

export function useFinance() {
  const [view, setView] = useState<FinanceView | null>(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    let alive = true
    getJson<FinanceView>('/api/wallet/finance').then(v => { if (alive) setView(v) }, () => { if (alive) setError(true) })
    return () => { alive = false }
  }, [])
  return { view, error }
}

export type { SecurityView }
