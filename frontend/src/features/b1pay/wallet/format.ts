import type { WalletTx } from '../data/types'
import { useFormat } from '../format'
import { useB1payLanguage } from '../i18n'

export const signedMoney = (amount: number) => `${amount > 0 ? '+' : '−'}${Math.abs(amount).toLocaleString('en-US')}₮`
export const plainMoney = (amount: number) => `${amount.toLocaleString('en-US')} ₮`

/** Merchant name of a ledger row, or a plain label for money that came in. */
export const txTitle = (tx: WalletTx) => (tx.merchant ? tx.merchant.name : tx.type === 'topup' ? 'Wallet top-up' : 'Payment')

/** "Today · 18:42", "Yesterday · 12:30" or "12 Dec · 09:15". */
export function useWhen() {
  const { t } = useB1payLanguage()
  const f = useFormat()
  return (seconds: number) => {
    const d = new Date(seconds * 1000), now = new Date()
    const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
    const diff = Math.round((day(now) - day(d)) / 86_400_000)
    if (diff === 0) return `${t('Today')} · ${f.time(seconds)}`
    if (diff === 1) return `${t('Yesterday')} · ${f.time(seconds)}`
    return f.dateTime(seconds)
  }
}

