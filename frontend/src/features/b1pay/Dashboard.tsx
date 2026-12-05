import { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ArrowDownLeft, ArrowUpRight, KeyRound, ListOrdered, LogOut, Plus, ScanFace, ScanLine, Wallet as WalletIcon } from 'lucide-react'
import { Link, Navigate } from 'react-router-dom'
import { signOut, useSession, type Session } from './data/accounts'
import { useWallet } from './data/wallet'
import type { WalletTx } from './data/types'
import { money, useFormat } from './format'
import { useB1payLanguage } from './i18n'
import { ModeBadge } from './ModeBadge'
import '../../shared/product-pages.css'
import './b1pay.css'

export function Dashboard() {
  const session = useSession()
  const { t } = useB1payLanguage()
  if (!session) return <Navigate to="/b1pay/login" replace />
  if (!session.account.services.includes('b1pay')) {
    return (
      <article className="service-page b1pay-app" data-product="B1Pay">
        <div className="container b1pay-shell"><p className="b1pay-notice">{t('B1Pay is not activated for this account.')}</p>
          <div className="b1pay-notice-actions">
            {session.account.services.includes('b1attend') && <Link className="b1pay-btn" to="/b1attend/dashboard">{t('Go to B1Attend')}</Link>}
            {/* A full page load: the admin console has its own styles and sign-in check. */}
            {session.account.admin && <a className="b1pay-btn" href="/admin">{t('Open admin console')}</a>}
            <button className="b1pay-ghost" onClick={() => void signOut()}><LogOut size={15} />{t('Sign out')}</button>
          </div></div>
      </article>
    )
  }
  return <Bank session={session} />
}

/** Display-only account number derived from the user id (no real bank account exists). */
const accountNumber = (id: string) => {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  const digits = String(h).padStart(10, '0').slice(0, 10)
  return `B1 ${digits.slice(0, 4)} ${digits.slice(4, 8)} ${digits.slice(8)}`
}

function Bank({ session }: { session: Session }) {
  const { t } = useB1payLanguage()
  const format = useFormat()
  const { view, error, topUp, setPin } = useWallet(session)
  const txs = view?.transactions ?? []
  const spent = txs.filter(tx => tx.kind === 'payment').reduce((sum, tx) => sum - tx.amount, 0)
  const topped = txs.filter(tx => tx.kind === 'topup').reduce((sum, tx) => sum + tx.amount, 0)
  const payments = txs.filter(tx => tx.kind === 'payment').length

  return (
    <article className="service-page b1pay-app" data-product="B1Pay">
      <div className="container b1pay-shell">
        <header className="b1pay-bank-head">
          <div>
            <p className="b1pay-muted">{t('B1Pay account')}</p>
            <h1>{t('Hello, {name}').replace('{name}', session.account.name)}</h1>
          </div>
          <div className="b1pay-head-tools">
            <ModeBadge mode={session.mode} />
            <Link className="b1pay-btn is-outline" to="/demo-pos"><ScanLine size={16} aria-hidden="true" />{t('Demo POS')}</Link>
            <button className="b1pay-ghost" onClick={() => void signOut()}><LogOut size={15} aria-hidden="true" />{t('Sign out')}</button>
          </div>
        </header>
        {error && <p className="b1pay-notice" role="alert">{t('Could not load your wallet. Check that the backend is running.')}</p>}

        <div className="b1pay-grid">
          <div className="b1pay-stack">
            <section className="service-panel pay-panel b1pay-balance" aria-labelledby="balance-title">
              <div className="panel-bar"><span><WalletIcon size={18} aria-hidden="true" /> {t('Demo wallet')}</span><span className="pos-mono">{accountNumber(session.account.id)}</span></div>
              <div className="panel-body">
                <p id="balance-title" className="pos-copy">{t('Available balance')}</p>
                <p className="pos-big" aria-live="polite"><BalanceValue value={view?.balance} /></p>
                <dl className="b1pay-sums">
                  <div><dt><ArrowUpRight size={14} aria-hidden="true" />{t('Spent')}</dt><dd>{money(spent)}</dd></div>
                  <div><dt><ArrowDownLeft size={14} aria-hidden="true" />{t('Topped up')}</dt><dd>{money(topped)}</dd></div>
                  <div><dt><ListOrdered size={14} aria-hidden="true" />{t('Payments')}</dt><dd>{payments}</dd></div>
                </dl>
                <TopUp topUp={topUp} />
              </div>
            </section>
            {view && <PinCard pinSet={view.pin_set} threshold={view.pin_threshold} save={setPin} />}
          </div>

          <section className="b1pay-card" aria-labelledby="tx-title">
            <h2 id="tx-title"><ListOrdered size={20} aria-hidden="true" />{t('Transaction history')}</h2>
            <ul className="b1pay-tx">
              {txs.length === 0 && <li className="b1pay-muted">{t('No transactions yet.')}</li>}
              {txs.map(tx => <TxRow key={tx.id} tx={tx} when={format.dateTime(tx.created_at)} />)}
            </ul>
          </section>
        </div>
      </div>
    </article>
  )
}

function TxRow({ tx, when }: { tx: WalletTx; when: string }) {
  const { t } = useB1payLanguage()
  const Icon = tx.kind === 'topup' ? ArrowDownLeft : ScanFace
  return (
    <li>
      <span className={`b1pay-tx-icon is-${tx.kind}`} aria-hidden="true"><Icon size={16} /></span>
      <span>
        <strong>{tx.kind === 'topup' ? t('Top-up') : t('Campus café')}</strong>
        <small>{when}{tx.kind === 'payment' ? ` · ${t('Palm + face')}` : ''}</small>
      </span>
      <span className="b1pay-tx-amounts">
        <span className={`b1pay-amount is-${tx.kind}`}>{tx.amount > 0 ? '+' : '−'}{money(Math.abs(tx.amount))}</span>
        <small>{money(tx.balance_after)}</small>
      </span>
    </li>
  )
}

const TOPUP_MAX = 500_000

function TopUp({ topUp }: { topUp: (amount: number) => Promise<void> }) {
  const { t } = useB1payLanguage()
  const reduce = useReducedMotion()
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ ok: boolean; text: string; key: number } | null>(null)
  const amount = Number(value)
  return (
    <form className="b1pay-topup" onSubmit={async e => {
      e.preventDefault()
      if (!value || amount < 1 || amount > TOPUP_MAX) {
        setNote({ ok: false, text: t('Enter an amount from 1 to {max}.').replace('{max}', money(TOPUP_MAX)), key: Date.now() })
        return
      }
      setBusy(true)
      try {
        await topUp(amount)
        setNote({ ok: true, text: t('+{amount} added to your wallet.').replace('{amount}', money(amount)), key: Date.now() })
        setValue('')
      } catch {
        setNote({ ok: false, text: t('network'), key: Date.now() })
      } finally { setBusy(false) }
    }}>
      <label className="pos-copy b1pay-topup-label" htmlFor="topup-amount">{t('Top up (demo money)')}</label>
      <div className="b1pay-topup-row">
        <span className="b1pay-topup-field">
          <input id="topup-amount" inputMode="numeric" autoComplete="off" placeholder={t('Any amount')} value={value}
            onChange={e => { setValue(e.target.value.replace(/\D/g, '').slice(0, 6)); setNote(null) }} />
          <span>₮</span>
        </span>
        <button className="b1pay-btn" type="submit" disabled={busy || !value}><Plus size={16} aria-hidden="true" />{t('Top up')}</button>
      </div>
      <div className="pos-quick">
        {[5_000, 10_000, 20_000, 50_000, 100_000].map(v => (
          <button key={v} type="button" aria-pressed={amount === v} onClick={() => { setValue(String(v)); setNote(null) }}>{money(v)}</button>
        ))}
      </div>
      <AnimatePresence>
        {note && (
          <motion.p key={note.key} className={`b1pay-topup-note ${note.ok ? 'is-ok' : 'is-bad'}`} role="status"
            initial={reduce ? false : { opacity: 0, y: 6, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }}>
            {note.text}
          </motion.p>
        )}
      </AnimatePresence>
      <p className="b1pay-topup-hint">{t('Demo money only. No card or bank is charged.')}</p>
    </form>
  )
}

/** Balance figure that pops briefly whenever it changes (top-up or a POS payment). */
function BalanceValue({ value }: { value: number | undefined }) {
  const reduce = useReducedMotion()
  if (value === undefined) return <>…</>
  return (
    <motion.span key={value} className="b1pay-balance-value" initial={reduce ? false : { scale: 1.08, color: '#8fe3c0' }} animate={{ scale: 1, color: '#ffffff' }} transition={{ duration: 0.6 }}>
      {money(value)}
    </motion.span>
  )
}

type PinSave = (pin: string, password: string) => Promise<'ok' | 'bad_credentials' | 'pin_too_easy' | 'network'>

/** The 4-digit PIN asked at the POS for large payments. Set at registration; changed here with the account password. */
function PinCard({ pinSet, threshold, save }: { pinSet: boolean; threshold: number; save: PinSave }) {
  const { t } = useB1payLanguage()
  const [pin, setPinValue] = useState('')
  const [password, setPassword] = useState('')
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const messages = { ok: 'PIN saved.', bad_credentials: 'Wrong password.', pin_too_easy: 'Use 4 digits, not an easy PIN like 1111 or 1234.', network: 'network' }
  return (
    <section className="b1pay-card" aria-labelledby="pin-title">
      <h2 id="pin-title"><KeyRound size={20} aria-hidden="true" />{t('Payment PIN')}</h2>
      <p className="b1pay-muted">
        <span className={`b1pay-pill ${pinSet ? 'is-ok' : 'is-warn'}`}>{t(pinSet ? 'PIN set' : 'No PIN yet')}</span>{' '}
        {t('Payments of {limit} or more need this PIN at the terminal.').replace('{limit}', money(threshold))}
      </p>
      <form className="b1pay-pin-form" onSubmit={async e => {
        e.preventDefault()
        if (!/^\d{4}$/.test(pin)) return setNote({ ok: false, text: t(messages.pin_too_easy) })
        setBusy(true)
        const result = await save(pin, password)
        setBusy(false)
        setNote({ ok: result === 'ok', text: t(messages[result]) })
        if (result === 'ok') { setPinValue(''); setPassword('') }
      }}>
        <input type="password" inputMode="numeric" autoComplete="off" maxLength={4} aria-label={t('New 4-digit PIN')}
          placeholder={t('New 4-digit PIN')} value={pin} onChange={e => { setPinValue(e.target.value.replace(/\D/g, '').slice(0, 4)); setNote(null) }} />
        <input type="password" autoComplete="current-password" aria-label={t('Account password')}
          placeholder={t('Account password')} value={password} onChange={e => { setPassword(e.target.value); setNote(null) }} />
        <button className="b1pay-btn" type="submit" disabled={busy || pin.length !== 4 || !password}>{t('Save PIN')}</button>
      </form>
      {note && <p className={note.ok ? 'b1pay-muted' : 'b1pay-notice'} role={note.ok ? 'status' : 'alert'}>{note.text}</p>}
    </section>
  )
}
