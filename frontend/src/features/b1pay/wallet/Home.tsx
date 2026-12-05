import { Eye, EyeOff, History, Plus, ShieldCheck, TrendingDown, TrendingUp, Wallet as WalletIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useB1payLanguage } from '../i18n'
import { useWalletContext } from './context'
import { useBalanceHidden } from './theme'
import { Empty, Pill, TxRow } from './ui'

/** Display-only account number derived from the user id (no real bank account exists). */
const lastDigits = (id: string) => {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return String(h % 10000).padStart(4, '0')
}

export function Home() {
  const { t } = useB1payLanguage()
  const { session, wallet } = useWalletContext()
  const [hidden, toggle] = useBalanceHidden()
  const view = wallet.view
  const first = session.account.name.split(/\s+/)[0]
  const sec = view?.security
  return (
    <div className="pw-stack">
      <header className="pw-head">
        <p>{t('Welcome')}</p>
        <h1>{first}</h1>
      </header>

      <section className="pw-balance" aria-label={t('Available balance')}>
        <div className="pw-balance-row">
          <span>{t('Available balance')}
            <button type="button" className="pw-eye" onClick={toggle} aria-label={t(hidden ? 'Show balance' : 'Hide balance')} aria-pressed={hidden}>{hidden ? <EyeOff size={17} /> : <Eye size={17} />}</button>
          </span>
          <WalletIcon size={22} aria-hidden="true" />
        </div>
        {view
          ? <strong className="pw-balance-value">{hidden ? '•••••• ₮' : `${view.balance.toLocaleString('en-US')}.00 ₮`}</strong>
          : <span className="pw-skel pw-skel-balance" aria-hidden="true" />}
        <div className="pw-balance-row is-foot"><span>BioOne Wallet</span><span>•••• {lastDigits(session.account.id)}</span></div>
        <small className="pw-balance-demo">{t('Demo money. Not a real bank account.')}</small>
      </section>
      {wallet.error && !view && <p className="pw-error" role="alert">{t('The wallet could not be loaded. Is the B1Pay API running?')}</p>}

      <nav className="pw-quick" aria-label={t('Quick actions')}>
        <Link to="/b1pay/top-up"><span><Plus size={22} aria-hidden="true" /></span>{t('Top up')}</Link>
        <Link to="/b1pay/transactions"><span><History size={22} aria-hidden="true" /></span>{t('Statement')}</Link>
        <Link to="/b1pay/biometrics"><span><ShieldCheck size={22} aria-hidden="true" /></span>{t('Security')}</Link>
      </nav>

      <div className="pw-two">
        <div className="pw-mini"><span><TrendingUp size={16} aria-hidden="true" />{t('Income this month')}</span>
          <strong className="is-in">{view ? (hidden ? '••••' : `+${view.month_income.toLocaleString('en-US')}₮`) : <i className="pw-skel pw-skel-line" />}</strong></div>
        <div className="pw-mini"><span><TrendingDown size={16} aria-hidden="true" />{t('Spending this month')}</span>
          <strong>{view ? (hidden ? '••••' : `−${view.month_expense.toLocaleString('en-US')}₮`) : <i className="pw-skel pw-skel-line" />}</strong></div>
      </div>

      <div className="pw-cols">
        <section className="pw-card" aria-labelledby="recent-title">
          <div className="pw-card-head"><h2 id="recent-title">{t('Recent transactions')}</h2><Link to="/b1pay/transactions">{t('See all')}</Link></div>
          {!view ? <ul className="pw-list">{[0, 1, 2].map(i => <li key={i}><i className="pw-skel pw-skel-row" /></li>)}</ul>
            : view.transactions.length === 0 ? <Empty>{t('No transactions yet.')}</Empty>
              : <ul className="pw-list">{view.transactions.slice(0, 5).map(tx => <TxRow key={tx.id} tx={tx} />)}</ul>}
        </section>

        <section className="pw-card" aria-labelledby="bio-title">
          <div className="pw-card-head"><h2 id="bio-title">{t('Biometric payment')}</h2><Link to="/b1pay/biometrics">{t('Manage')}</Link></div>
          {!sec ? <i className="pw-skel pw-skel-row" /> : (
            <ul className="pw-status">
              <li><i className={sec.biometrics.palm.enrolled ? 'is-on' : undefined} />Palm · {t(sec.biometrics.palm.enrolled ? 'Active' : 'Not enrolled')}</li>
              <li><i className={sec.biometrics.face.enrolled ? 'is-on' : undefined} />Face · {t(sec.biometrics.face.enrolled ? 'Active' : 'Not enrolled')}</li>
              <li><i className={sec.pin_set ? 'is-on' : undefined} />PIN · {t(sec.pin_set ? 'Set' : 'Not set')}</li>
              <li><Pill tone={sec.biometric_payment_enabled ? 'ok' : 'bad'}>{t(sec.biometric_payment_enabled ? 'Payments on' : 'Payments paused')}</Pill></li>
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
