import { useCallback, useEffect, useState } from 'react'
import type { WalletView } from '../../b1pay/data/types'
import type { Pass } from './store'

/** The signed-in customer's real B1Pay wallet (server ledger, fictional money). B1Pass keeps no balance of its own. */
type WalletState =
  | { status: 'loading' | 'signed_out' | 'not_member' | 'error' }
  | { status: 'ready'; balance: number; pinThreshold: number; pinSet: boolean; biometricOn: boolean; faceEnrolled: boolean }
export type PassWallet = WalletState & { reload: () => void }

export function usePassWallet(enabled: boolean): PassWallet {
  const [state, setState] = useState<WalletState>({ status: 'loading' })
  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/wallet', { credentials: 'same-origin' })
      if (res.status === 401) return setState({ status: 'signed_out' })
      if (res.status === 403) return setState({ status: 'not_member' })
      if (!res.ok) return setState({ status: 'error' })
      const view: WalletView = await res.json()
      setState({ status: 'ready', balance: view.balance, pinThreshold: view.security.pin_threshold, pinSet: view.security.pin_set,
        biometricOn: view.security.biometric_payment_enabled, faceEnrolled: !!view.security.biometrics?.face?.enrolled })
    } catch { setState({ status: 'error' }) }
  }, [])
  useEffect(() => {
    if (!enabled) return
    const first = setTimeout(() => void load(), 0)
    const timer = setInterval(() => void load(), 8000)
    return () => { clearTimeout(first); clearInterval(timer) }
  }, [enabled, load])
  return { ...state, reload: () => void load() }
}

export type PayOutcome =
  | { ok: true; transactionId: string; balanceAfter: number; duplicate: boolean; pass: Pass }
  | { ok: false; reason: string; attemptsLeft?: number; lockedSeconds?: number }

/** Pay for a ticket: the server reads the price, checks the customer's face 1:1, the PIN rule and the balance, then debits and issues
    the pass in one transaction, once per `key`. */
export async function payForPass(input: { eventId: string; typeId: string; sample: string; pin?: string; key: string }): Promise<PayOutcome> {
  let res: Response
  try {
    res = await fetch('/api/wallet/pass-purchase', {
      method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': input.key },
      body: JSON.stringify({ event_id: input.eventId, type_id: input.typeId, sample: input.sample, pin: input.pin || null }),
    })
  } catch { return { ok: false, reason: 'network' } }
  const body = await res.json().catch(() => ({}))
  if (res.ok && body.status === 'paid') return { ok: true, transactionId: String(body.transaction_id), balanceAfter: body.balance_after, duplicate: !!body.duplicate, pass: body.pass }
  if (res.ok) return { ok: false, reason: String(body.reason ?? 'failed'), attemptsLeft: body.attempts_left, lockedSeconds: body.locked_seconds }
  return { ok: false, reason: typeof body.detail === 'string' ? body.detail : `http_${res.status}` }
}
