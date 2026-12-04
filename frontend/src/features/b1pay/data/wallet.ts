import { useCallback, useEffect, useState } from 'react'
import type { Session } from './accounts'
import { ApiError, type WalletView } from './types'

/** The signed-in customer's demo wallet, read from the server ledger (/api/wallet). Fictional money. */
export function useWallet(session: Session) {
  const [view, setView] = useState<WalletView | null>(null)
  const [error, setError] = useState(false)
  const userId = session.account.id

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/wallet', { credentials: 'same-origin' })
      if (!res.ok) throw new ApiError(res.status, 'wallet')
      setView(await res.json())
      setError(false)
    } catch {
      setError(true)
    }
  }, [])

  // A POS payment lands on the server, so poll gently instead of keeping a copy in the browser.
  useEffect(() => {
    const first = setTimeout(() => void load(), 0)
    const timer = setInterval(() => void load(), 8000)
    return () => { clearTimeout(first); clearInterval(timer) }
  }, [load, userId])

  return {
    view,
    error,
    async topUp(amount: number) {
      const res = await fetch('/api/wallet/topup', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ amount }),
      })
      if (!res.ok) throw new ApiError(res.status, 'topup')
      await load()
    },
    /** Set or change the 4-digit PIN; the server re-checks the account password. */
    async setPin(pin: string, password: string): Promise<'ok' | 'bad_credentials' | 'pin_too_easy' | 'network'> {
      const res = await fetch('/api/wallet/pin', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin, password }),
      }).catch(() => null)
      if (!res) return 'network'
      if (res.ok) { await load(); return 'ok' }
      if (res.status === 401) return 'bad_credentials'
      if (res.status === 422) return 'pin_too_easy'
      return 'network'
    },
  }
}
