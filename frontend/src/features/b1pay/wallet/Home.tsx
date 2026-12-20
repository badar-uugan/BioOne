import type { ElementType } from 'react'
import { Eye, EyeOff, Hand, KeyRound, List, Plus, ScanFace, ShieldCheck, TrendingDown, TrendingUp } from 'lucide-react'
import { HugeiconsIcon } from '@hugeicons/react'
import { Invoice03Icon, PieChartIcon, ShieldKeyIcon, WalletAdd01Icon } from '@hugeicons/core-free-icons'
import { Link } from 'react-router-dom'
import { useB1payLanguage } from '../i18n'
import { useWalletContext } from './context'
import ReflectiveCard from '../../../shared/ReflectiveCard'
import { useBalanceHidden, useWideScreen } from './theme'
import { Empty, TxRow, GlassCard } from './ui'

/** Display-only account number derived from the user id (no real bank account exists). */
const lastDigits = (id: string) => {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return String(h % 10000).padStart(4, '0')
}

const money = (value: number) => value.toLocaleString('en-US')

/** One biometric-payment item: an icon, its name and whether it is switched on. */
function BioTile({ icon: Icon, label, on, text }: { icon: typeof Hand; label: string; on: boolean; text: string }) {
  return (
    <li>
      <GlassCard variant="clear" className={`pw-bpay-tile${on ? ' is-on' : ''}`}>
        <span className="pw-bpay-icon"><Icon size={20} strokeWidth={1.8} aria-hidden="true" /></span>
        <strong>{label}</strong>
        <small><i aria-hidden="true" />{text}</small>
      </GlassCard>
    </li>
  )
}

export function Home() {
  const { t } = useB1payLanguage()
  const { session, wallet } = useWalletContext()
  const [hidden, toggle] = useBalanceHidden()
  const view = wallet.view
  const sec = view?.security
  // The hero is a glass card on desktop and sits straight on the background on a phone.
  const Hero: ElementType = useWideScreen() ? GlassCard : 'section'
  return (
    <div className="pw-home">
      <Hero className="pw-hero" aria-label={t('Available balance')}>
        <div className="pw-hello">
          <div><p>{t('Good day')}</p><h1>{session.account.name}</h1></div>
          <button type="button" className="pw-round" onClick={toggle} aria-label={t(hidden ? 'Show balance' : 'Hide balance')} aria-pressed={hidden}>
            {hidden ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        </div>
        <div className="pw-bal">
          <span>{t('Available balance')}</span>
          {view
            ? <strong>{hidden ? '******' : money(view.balance)}<small>{hidden ? '' : '.00'} ₮</small></strong>
            : <span className="pw-skel pw-skel-balance" aria-hidden="true" />}
        </div>
        <nav className="pw-quick" aria-label={t('Quick actions')}>
          <Link to="/b1pay/top-up" className="is-primary"><GlassCard className="pw-qi" interactive tint="#2f6bff"><HugeiconsIcon icon={WalletAdd01Icon} size={24} strokeWidth={1.6} /></GlassCard>{t('Top up')}</Link>
          <Link to="/b1pay/transactions"><GlassCard className="pw-qi" interactive><HugeiconsIcon icon={Invoice03Icon} size={24} strokeWidth={1.6} /></GlassCard>{t('Statement')}</Link>
          <Link to="/b1pay/finance"><GlassCard className="pw-qi" interactive><HugeiconsIcon icon={PieChartIcon} size={24} strokeWidth={1.6} /></GlassCard>{t('Finance')}</Link>
          <Link to="/b1pay/biometrics"><GlassCard className="pw-qi" interactive><HugeiconsIcon icon={ShieldKeyIcon} size={24} strokeWidth={1.6} /></GlassCard>{t('Security')}</Link>
        </nav>
      </Hero>

      <div className="pw-sheet">
      <GlassCard className="pw-card pw-wallet" aria-labelledby="wallet-title">
        <div className="pw-card-head"><h2 id="wallet-title">{t('Wallet')}</h2>
          <span className="pw-head-actions">
            <Link to="/b1pay/top-up" className="pw-round is-small" aria-label={t('Top up')}><Plus size={18} aria-hidden="true" /></Link>
            <Link to="/b1pay/transactions" className="pw-round is-small" aria-label={t('Statement')}><List size={18} aria-hidden="true" /></Link>
          </span></div>
        <ReflectiveCard className="pw-rcard" theme="dark" tint="#4f8cff" width="100%" height={210} radius={22}
          intro={false} blurStrength={8} badge="B1Pay" status={t('Demo')} name={session.account.name} role=""
          idLabel="BioOne Wallet" idValue={`**** ${lastDigits(session.account.id)}`} />
        <small className="pw-fine">{t('Demo money. Not a real bank account.')}</small>
      </GlassCard>

      <div className="pw-side-col">
        {wallet.error && !view && <p className="pw-error" role="alert">{t('The wallet could not be loaded. Is the B1Pay API running?')}</p>}

        <div className="pw-two">
          <GlassCard className="pw-mini"><span><TrendingUp size={16} aria-hidden="true" />{t('Income this month')}</span>
            <strong className="is-in">{view ? (hidden ? '****' : `+${money(view.month_income)}₮`) : <i className="pw-skel pw-skel-line" />}</strong></GlassCard>
          <GlassCard className="pw-mini"><span><TrendingDown size={16} aria-hidden="true" />{t('Spending this month')}</span>
            <strong className="is-out">{view ? (hidden ? '****' : `−${money(view.month_expense)}₮`) : <i className="pw-skel pw-skel-line" />}</strong></GlassCard>
        </div>

        <GlassCard className="pw-card" aria-labelledby="recent-title">
          <div className="pw-card-head"><h2 id="recent-title">{t('Recent transactions')}</h2><Link to="/b1pay/transactions">{t('See all')}</Link></div>
          {!view ? <ul className="pw-list">{[0, 1, 2].map(i => <li key={i}><i className="pw-skel pw-skel-row" /></li>)}</ul>
            : view.transactions.length === 0 ? <Empty>{t('No transactions yet.')}</Empty>
              : <ul className="pw-list">{view.transactions.slice(0, 5).map(tx => <TxRow key={tx.id} tx={tx} />)}</ul>}
        </GlassCard>
      </div>

      <GlassCard className="pw-card pw-bpay" aria-labelledby="bio-title">
        <div className="pw-card-head"><h2 id="bio-title">{t('Biometric payment')}</h2><Link to="/b1pay/biometrics">{t('Manage')}</Link></div>
        {!sec ? <i className="pw-skel pw-skel-row" /> : (
          <ul className="pw-bpay-grid">
            <BioTile icon={Hand} label={t('Palm')} on={sec.biometrics.palm.enrolled} text={t(sec.biometrics.palm.enrolled ? 'Active' : 'Not enrolled')} />
            <BioTile icon={ScanFace} label={t('Face')} on={sec.biometrics.face.enrolled} text={t(sec.biometrics.face.enrolled ? 'Active' : 'Not enrolled')} />
            <BioTile icon={KeyRound} label="PIN" on={sec.pin_set} text={t(sec.pin_set ? 'Set' : 'Not set')} />
            <BioTile icon={ShieldCheck} label={t('Payments')} on={sec.biometric_payment_enabled} text={t(sec.biometric_payment_enabled ? 'Payments on' : 'Payments paused')} />
          </ul>
        )}
      </GlassCard>
      </div>
    </div>
  )
}
