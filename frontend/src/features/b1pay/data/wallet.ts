import { useEffect } from 'react'
import type { Session } from './accounts'
import { demoSetPin, demoTopUp, demoWalletView, ensureDemoWallet, useDemoPayState } from './demo'

/**
 * The signed-in customer's wallet. The BioOne backend has no wallet tables yet, so every wallet
 * (demo or real account) is demo money kept in this browser, keyed by the account id.
 * TODO(backend): move to b1pay.wallets / b1pay.transactions when the schema gets them.
 */
export function useWallet(session: Session) {
  const demoState = useDemoPayState() // re-render when a POS payment lands
  const userId = session.account.id
  useEffect(() => { ensureDemoWallet(userId) }, [userId])
  return {
    view: demoWalletViewFor(userId, demoState),
    error: false,
    async topUp(amount: number) { demoTopUp(userId, amount) },
    async setPin(pin: string) { return demoSetPin(userId, pin) },
  }
}

// demoState is passed only so React re-computes the view when the store changes.
function demoWalletViewFor(userId: string, _state: unknown) {
  void _state
  return demoWalletView(userId)
}
