import { forwardRef, useEffect, type AnchorHTMLAttributes } from 'react'
import { ArrowLeftRight, ChartColumn, House, LogOut, Moon, ScanFace, ScanLine, Settings as SettingsIcon, Sun } from 'lucide-react'
import { TabBar } from 'glisse'
import 'glisse/styles.css'
import { motion, useReducedMotion } from 'motion/react'
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom'
import { signOut, useSession } from '../data/accounts'
import { useWallet } from '../data/wallet'
import { useB1payLanguage } from '../i18n'
import Aurora from '../../../shared/Aurora'
import { AURORA, useAurora, usePayTheme } from './theme'
import './wallet.css'
import { ProductName } from '../../../shared/ProductName'
import { ProductNavbar } from '../../../shared/ProductNavbar'

const NAV = [
  { to: '/b1pay/dashboard', label: 'Home', icon: House },
  { to: '/b1pay/transactions', label: 'Transactions', icon: ArrowLeftRight },
  { to: '/b1pay/finance', label: 'Finance', icon: ChartColumn },
  { to: '/b1pay/biometrics', label: 'Biometrics', icon: ScanFace },
  { to: '/b1pay/settings', label: 'Settings', icon: SettingsIcon },
] as const

/** Glisse renders link tabs as plain anchors with an href; this hands them to the router so navigation stays client-side. */
const RouterLink = forwardRef<HTMLAnchorElement, AnchorHTMLAttributes<HTMLAnchorElement> & { href?: string }>(({ href, ...rest }, ref) => (
  <Link ref={ref} to={href ?? '#'} {...rest} />
))
RouterLink.displayName = 'RouterLink'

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
          <h1><ProductName name="B1Pay" /></h1>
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
  const [aurora] = useAurora()
  const wallet = useWallet(session)
  const location = useLocation()
  const reduce = useReducedMotion()
  const current = NAV.find(({ to }) => location.pathname === to || location.pathname.startsWith(`${to}/`))?.to ?? null
  const textTabs = NAV.map(({ to, label }) => ({ value: to, href: to, label: t(label) }))
  const iconTabs = NAV.map(({ to, label, icon: Icon }) => ({ value: to, href: to, label: t(label), icon: <Icon size={22} aria-hidden="true" /> }))
  // Paint the page and the browser's top and bottom bars with the wallet colour, so no black strip shows on phones.
  const barColour = theme === 'light' ? '#f3f5f9' : aurora === 'off' ? '#0a0d14' : AURORA[aurora].stops[0]
  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    const before = { meta: meta?.content, html: document.documentElement.style.backgroundColor, body: document.body.style.backgroundColor }
    const page = theme === 'light' ? '#f3f5f9' : '#0a0d14'
    if (meta) meta.content = barColour
    document.documentElement.style.backgroundColor = page
    document.body.style.backgroundColor = page
    return () => {
      if (meta && before.meta !== undefined) meta.content = before.meta
      document.documentElement.style.backgroundColor = before.html
      document.body.style.backgroundColor = before.body
    }
  }, [barColour, theme])
  useEffect(() => { window.scrollTo(0, 0) }, [location.pathname])
  const initials = session.account.name.split(/\s+/).map(p => p[0]).slice(0, 2).join('').toUpperCase()
  return (
    <div className="pw" data-theme={theme} data-wash={aurora === 'blue' ? '' : undefined}>
      {aurora === 'blue' && <div className="pw-wash" aria-hidden="true" />}
      {aurora !== 'off' && aurora !== 'blue' && (
        <div className="pw-aurora" aria-hidden="true">
          <Aurora key={aurora} colorStops={AURORA[aurora].stops} lightMode={theme === 'light'} height={0.62} amplitude={1.1} blend={0.65}
            glow={0.8} speed={1.1} layers={2} brightness={theme === 'light' ? 1 : 1.05} mouseInteraction={false} />
        </div>
      )}
      <ProductNavbar current="b1pay" tone={theme} />
      <header className="pw-top">
        <Link to="/b1pay/dashboard" className="pw-brand" aria-label="B1Pay"><span><ProductName name="B1Pay" /></span></Link>
        <TabBar className="pw-tabs" aria-label={t('B1Pay navigation')} items={textTabs} value={current} link={RouterLink} />
        <div className="pw-top-end">
          <Link to="/b1pay/demo-pos" className="pw-chip"><ScanLine size={16} aria-hidden="true" /><span>{t('Try the demo POS')}</span></Link>
          <button type="button" className="pw-round" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            aria-label={`${t('Appearance')}: ${t(theme === 'dark' ? 'Light' : 'Dark')}`} title={t(theme === 'dark' ? 'Light' : 'Dark')}>
            {theme === 'dark' ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
          </button>
          <Link to="/b1pay/settings" className="pw-round pw-avatar" aria-label={t('Settings')}>{initials || '·'}</Link>
        </div>
      </header>
      <motion.main key={location.pathname} className="pw-page" initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}>
        <Outlet context={{ session, wallet }} />
      </motion.main>
      <TabBar className="pw-bottom" aria-label={t('B1Pay navigation')} items={iconTabs} value={current} link={RouterLink} />
    </div>
  )
}
