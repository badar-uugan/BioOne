import { ArrowDownLeft, ArrowUpRight, Check, Minus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { MerchantGlyph } from '../data/MerchantGlyph'
import type { WalletTx } from '../data/types'
import { useB1payLanguage } from '../i18n'
import { signedMoney, txTitle, useWhen } from './format'

export function TxIcon({ tx }: { tx: WalletTx }) {
  if (tx.type === 'topup') return <span className="pw-txicon is-in"><ArrowDownLeft size={18} aria-hidden="true" /></span>
  return <span className="pw-txicon">{tx.merchant ? <MerchantGlyph category={tx.merchant.category} size={18} /> : <ArrowUpRight size={18} aria-hidden="true" />}</span>
}

export function TxRow({ tx }: { tx: WalletTx }) {
  const { t } = useB1payLanguage()
  const when = useWhen()
  return (
    <li>
      <Link className="pw-tx" to={`/b1pay/transactions/${tx.id}`}>
        <TxIcon tx={tx} />
        <span className="pw-tx-main"><strong>{t(txTitle(tx))}</strong><small>{when(tx.created_at)}</small></span>
        <span className={`pw-tx-amt${tx.amount > 0 ? ' is-in' : ''}`}>{signedMoney(tx.amount)}</span>
      </Link>
    </li>
  )
}

export function Pill({ tone, children }: { tone: 'ok' | 'bad' | 'muted'; children: React.ReactNode }) {
  return <span className={`pw-pill is-${tone}`}>{children}</span>
}

/** One verification line on a receipt: verified, not used, or not needed. */
export function CheckRow({ label, state }: { label: string; state: 'yes' | 'no' }) {
  const { t } = useB1payLanguage()
  return (
    <div className="pw-check"><dt>{label}</dt>
      <dd className={state === 'yes' ? 'is-yes' : undefined}>{state === 'yes' ? <><Check size={15} aria-hidden="true" />{t('Verified')}</> : <><Minus size={15} aria-hidden="true" />{t('Not used')}</>}</dd></div>
  )
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="pw-empty">{children}</p>
}
