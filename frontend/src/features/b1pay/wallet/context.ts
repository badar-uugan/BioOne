import { useOutletContext } from 'react-router-dom'
import type { Session } from '../data/accounts'
import type { useWallet } from '../data/wallet'

export type WalletContext = { session: Session; wallet: ReturnType<typeof useWallet> }
export const useWalletContext = () => useOutletContext<WalletContext>()
