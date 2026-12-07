import { ArrowLeft, ShieldCheck } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { useTransaction } from '../data/wallet'
import { useFormat } from '../format'
import { useB1payLanguage } from '../i18n'
import { signedMoney, txTitle } from './format'
import { CheckRow, Pill, TxIcon } from './ui'

/** Receipt of one ledger row. Only what a customer needs: no scores, vectors or other model internals. */
export function TransactionDetail() {
  const { t } = useB1payLanguage()
  const { id } = useParams()
  const f = useFormat()
  const tx = useTransaction(id)
  return (
    <div className="pw-stack">
      <Link className="pw-back" to="/b1pay/transactions"><ArrowLeft size={16} aria-hidden="true" />{t('Transactions')}</Link>
      {tx === undefined && <i className="pw-skel pw-skel-receipt" aria-hidden="true" />}
      {tx === null && <p className="pw-error" role="alert">{t('Transaction not found.')}</p>}
      {tx && (
        <article className="pw-receipt">
          <div className="pw-receipt-top"><TxIcon tx={tx} /><h1>{t(txTitle(tx))}</h1>
            <strong className={tx.amount > 0 ? 'is-in' : undefined}>{signedMoney(tx.amount)}</strong>
            <Pill tone={tx.status === 'completed' ? 'ok' : 'bad'}>{t(tx.status === 'completed' ? 'Completed' : tx.status === 'cancelled' ? 'Cancelled' : 'Failed')}</Pill></div>
          <dl className="pw-dl">
            <div><dt>{t('Transaction number')}</dt><dd className="pw-mono">{tx.id.slice(0, 8).toUpperCase()}</dd></div>
            <div><dt>{t('Merchant')}</dt><dd>{t(txTitle(tx))}</dd></div>
            <div><dt>{t('Amount')}</dt><dd>{signedMoney(tx.amount)}</dd></div>
            <div><dt>{t('Date and time')}</dt><dd>{f.dateTime(tx.created_at)}</dd></div>
            <div><dt>{t('Status')}</dt><dd>{t(tx.status === 'completed' ? 'Completed' : tx.status === 'cancelled' ? 'Cancelled' : 'Failed')}</dd></div>
          </dl>
          {tx.type === 'payment' && (
            <dl className="pw-dl is-checks" aria-label={t('Verification')}>
              <CheckRow label={t('Palm recognition')} state={tx.verification.palm ? 'yes' : 'no'} />
              <CheckRow label={t('Face verification')} state={tx.verification.face ? 'yes' : 'no'} />
              <div className="pw-check"><dt>PIN</dt><dd className={tx.verification.pin ? 'is-yes' : undefined}>{t(tx.verification.pin ? 'Used' : 'Not needed')}</dd></div>
            </dl>
          )}
          <p className="pw-secured"><ShieldCheck size={16} aria-hidden="true" />Secured by BioOne</p>
          <p className="pw-fine">{t('Demo money. Not a real bank account.')}</p>
        </article>
      )}
    </div>
  )
}
