import { useEffect, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, Hand, KeyRound, ListOrdered, Plus, ScanFace, UserRound, Wallet as WalletIcon } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { usePayClient } from './data/client'
import { demoSetPin, demoTopUp, maskName, useDemoState } from './data/demo'
import { STEP_UP_THRESHOLD, type Customer, type PayClient } from './data/types'
import { money, useFormat } from './format'
import { useB1payLanguage } from './i18n'

export function Wallet() {
  const client = usePayClient()
  if (!client) return null
  return client.mode === 'demo' ? <DemoWallet /> : <ApiWallet client={client} />
}

function DemoWallet() {
  const { t } = useB1payLanguage()
  const format = useFormat()
  const state = useDemoState()
  const [params, setParams] = useSearchParams()
  const customer = state.customers.find(c => c.id === params.get('as')) ?? state.customers[0]
  const txs = state.txs.filter(tx => tx.userId === customer.id).sort((a, b) => b.createdAt - a.createdAt)
  const spent = txs.filter(tx => tx.kind === 'payment').reduce((sum, tx) => sum - tx.amount, 0)
  const topped = txs.filter(tx => tx.kind === 'topup').reduce((sum, tx) => sum + tx.amount, 0)

  return (
    <div className="b1pay-wallet">
      <div className="b1pay-identity">
        <label>
          <span><UserRound size={16} aria-hidden="true" />{t('Viewing as')}</span>
          <select value={customer.id} onChange={e => setParams({ as: e.target.value }, { replace: true })}>
            {state.customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <p>{t('Demo identity. Real sign-in comes later.')}</p>
      </div>

      <div className="b1pay-grid">
        <div className="b1pay-stack">
          <section className="service-panel pay-panel b1pay-balance" aria-labelledby="balance-title">
            <div className="panel-bar"><span><WalletIcon size={18} aria-hidden="true" /> {maskName(customer.name)}</span><span>{t('Demo wallet')}</span></div>
            <div className="panel-body">
              <p id="balance-title" className="pos-copy">{t('Balance')}</p>
              <p className="pos-big">{money(customer.balance)}</p>
              <dl className="b1pay-sums">
                <div><dt><ArrowUpRight size={14} aria-hidden="true" />{t('Spent')}</dt><dd>{money(spent)}</dd></div>
                <div><dt><ArrowDownLeft size={14} aria-hidden="true" />{t('Topped up')}</dt><dd>{money(topped)}</dd></div>
              </dl>
              <p className="pos-copy b1pay-topup-label">{t('Top up (demo money)')}</p>
              <div className="pos-quick">
                {[10_000, 50_000, 100_000].map(v => (
                  <button key={v} type="button" onClick={() => demoTopUp(customer.id, v)}><Plus size={14} aria-hidden="true" />{money(v)}</button>
                ))}
              </div>
            </div>
          </section>
          <PinCard key={customer.id} userId={customer.id} hasPin={Boolean(customer.pinHash)} />
        </div>

        <section className="b1pay-card" aria-labelledby="tx-title">
          <h2 id="tx-title"><ListOrdered size={20} aria-hidden="true" />{t('Transactions')}</h2>
          <ul className="b1pay-tx">
            {txs.length === 0 && <li className="b1pay-muted">{t('No transactions yet.')}</li>}
            {txs.map(tx => (
              <li key={tx.id}>
                <span className={`b1pay-tx-icon is-${tx.kind}`} aria-hidden="true">
                  {tx.kind === 'topup' ? <ArrowDownLeft size={16} /> : tx.modality === 'face' ? <ScanFace size={16} /> : <Hand size={16} />}
                </span>
                <span>
                  <strong>{t(tx.kind === 'topup' ? 'Top-up' : 'Payment')}</strong>
                  <small>{tx.kind === 'payment' ? `${t('Campus café')} · ` : ''}{format.dateTime(tx.createdAt / 1000)}</small>
                </span>
                <span className={`b1pay-amount is-${tx.kind}`}>{tx.amount > 0 ? '+' : '−'}{money(Math.abs(tx.amount))}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}

function PinCard({ userId, hasPin }: { userId: string; hasPin: boolean }) {
  const { t } = useB1payLanguage()
  const [pin, setPin] = useState('')
  const [note, setNote] = useState('')
  return (
    <section className="b1pay-card" aria-labelledby="pin-title">
      <h2 id="pin-title"><KeyRound size={20} aria-hidden="true" />{t('Payment PIN')}</h2>
      <p className="b1pay-muted">
        <span className={`b1pay-pill ${hasPin ? 'is-ok' : 'is-warn'}`}>{t(hasPin ? 'PIN set' : 'No PIN yet')}</span>{' '}
        {t('Payments above {limit} need this PIN at the terminal.').replace('{limit}', money(STEP_UP_THRESHOLD))}
      </p>
      <form className="b1pay-pin-form" onSubmit={async e => {
        e.preventDefault()
        const ok = await demoSetPin(userId, pin)
        setNote(ok ? 'PIN saved.' : 'Use 4 to 6 digits.')
        if (ok) setPin('')
      }}>
        <label className="sr-only" htmlFor="new-pin">{t('New PIN (4–6 digits)')}</label>
        <input id="new-pin" type="password" inputMode="numeric" autoComplete="new-password" maxLength={6}
          placeholder={t('New PIN (4–6 digits)')} value={pin} onChange={e => { setPin(e.target.value.replace(/\D/g, '')); setNote('') }} />
        <button className="b1pay-btn" type="submit">{t('Save PIN')}</button>
      </form>
      {note && <p className="b1pay-muted" role="status">{t(note)}</p>}
    </section>
  )
}

function ApiWallet({ client }: { client: PayClient }) {
  const { t } = useB1payLanguage()
  const [customers, setCustomers] = useState<Customer[]>([])
  useEffect(() => { void client.customers().then(setCustomers, () => setCustomers([])) }, [client])
  return (
    <div className="b1pay-wallet">
      <p className="b1pay-notice">{t('History, top-up and PIN need sign-in, which is not built yet. Balances below come from the live API.')}</p>
      <section className="b1pay-card">
        <h2><WalletIcon size={20} aria-hidden="true" />{t('Balance')}</h2>
        <ul className="b1pay-tx">
          {customers.map(c => (
            <li key={c.id}><span className="b1pay-tx-icon" aria-hidden="true"><UserRound size={16} /></span><span><strong>{c.display_name}</strong></span><span className="b1pay-amount">{money(c.balance)}</span></li>
          ))}
        </ul>
      </section>
    </div>
  )
}
