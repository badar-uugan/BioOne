import { ArrowLeftRight, ChartColumn, House, LogOut, Moon, ScanFace, ScanLine, Settings as SettingsIcon, Sun } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router-dom'
import { signOut, useSession } from '../data/accounts'
import { useWallet } from '../data/wallet'
import { useB1payLanguage } from '../i18n'
import { usePayTheme } from './theme'
import './wallet.css'

const NAV = [
  { to: '/b1pay/dashboard', label: 'Home', icon: House },
  { to: '/b1pay/transactions', label: 'Transactions', icon: ArrowLeftRight },
  { to: '/b1pay/finance', label: 'Finance', icon: ChartColumn },
  { to: '/b1pay/biometrics', label: 'Biometrics', icon: ScanFace },
  { to: '/b1pay/settings', label: 'Settings', icon: SettingsIcon },
] as const

/** Signed-in B1Pay area: auth guard, sidebar (desktop), bottom navigation (mobile) and the shared wallet data. */
export function WalletShell() {
  const session = useSession()
  const [theme] = usePayTheme()
  const { t } = useB1payLanguage()
  if (!session) return <Navigate to="/b1pay/login" replace />
  if (!session.account.services.includes('b1pay')) {
    return (
      <div className="pw" data-theme={theme}>
        <div className="pw-blocked">
          <h1>B1<b>Pay</b></h1>
          <p>{t('B1Pay is not activated for this account.')}</p>
          <div className="pw-actions">
            {session.account.services.includes('b1attend') && <Link className="pw-btn" to="/b1attend/dashboard">{t('Go to B1Attend')}</Link>}
            {/* A full page load: the admin console has its own styles and sign-in check. */}
            {session.account.admin && <a className="pw-btn" href="/admin">{t('Open admin console')}</a>}
            <button className="pw-btn is-ghost" onClick={() => void signOut()}><LogOut size={16} />{t('Sign out')}</button>
          </div>
        </div>
      </div>
    )
  }
  return <Wallet session={session} />
}

function Wallet({ session }: { session: NonNullable<ReturnType<typeof useSession>> }) {
  const { t } = useB1payLanguage()
  const [theme, setTheme] = usePayTheme()
  const wallet = useWallet(session)
  const location = useLocation()
  const reduce = useReducedMotion()
  const initials = session.account.name.split(/\s+/).map(p => p[0]).slice(0, 2).join('').toUpperCase()
  return (
    <div className="pw" data-theme={theme}>
      <aside className="pw-side" aria-label={t('B1Pay navigation')}>
        <div className="pw-brand"><span>B1<b>Pay</b></span><small>{t('PERSONAL WALLET')}</small></div>
        <nav>
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={({ isActive }) => (isActive ? 'is-active' : undefined)}><Icon size={19} aria-hidden="true" />{t(label)}</NavLink>
          ))}
        </nav>
        <div className="pw-side-foot">
          <Link to="/b1pay/demo-pos" className="pw-posmini"><ScanLine size={16} aria-hidden="true" />{t('Try the demo POS')}</Link>
          <small>Powered by BioOne</small>
        </div>
      </aside>
      <div className="pw-main">
        <header className="pw-top">
          <div className="pw-brand is-mobile"><span>B1<b>Pay</b></span></div>
          <span className="pw-demo">{t('DEMO ACCOUNT')}</span>
          <button type="button" className="pw-theme" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            aria-label={`${t('Appearance')}: ${t(theme === 'dark' ? 'Light' : 'Dark')}`} title={t(theme === 'dark' ? 'Light' : 'Dark')}>
            {theme === 'dark' ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
          </button>
          <Link to="/b1pay/settings" className="pw-avatar" aria-label={t('Settings')}>{initials || '·'}</Link>
        </header>
        <motion.main key={location.pathname} className="pw-page" initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}>
          <Outlet context={{ session, wallet }} />
        </motion.main>
      </div>
      <nav className="pw-bottom" aria-label={t('B1Pay navigation')}>
        {NAV.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} className={({ isActive }) => (isActive ? 'is-active' : undefined)}><Icon size={22} aria-hidden="true" /><span>{t(label)}</span></NavLink>
        ))}
      </nav>
    </div>
  )
}
