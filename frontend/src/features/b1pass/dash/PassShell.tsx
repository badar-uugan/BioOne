import { forwardRef, useEffect, type AnchorHTMLAttributes } from 'react'
import { History, House, Moon, ScanLine, Store, Sun, Ticket } from 'lucide-react'
import { TabBar } from 'glisse'
import 'glisse/styles.css'
import { motion } from 'motion/react'
import { usePageMotion } from '@/shared/usePageMotion'
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom'
import Aurora from '../../../shared/Aurora'
import { ProductName } from '../../../shared/ProductName'
import { ProductNavbar } from '../../../shared/ProductNavbar'
import { usePerson, type Person } from '../data/person'
import { setTheme, useB1passTheme } from '../data/theme'
import { useB1passLanguage } from '../i18n'
import '../../b1pay/wallet/wallet.css'
import '../../../shared/product-pages.css'
import '../pass.css'

const BASE = '/b1pass'
/** Warm yellow and pale gold, B1Pass's accent. */
const STOPS = ['#e8a90c', '#f5c518', '#fbe38a']
/** Dark mode: deep tones of the same colour, so white labels and the wordmark stay readable over the aurora. */
const DARK_STOPS = ['#5c4300', '#8a6700', '#6b5000']
const NAV = [
  { to: `${BASE}/dashboard`, en: 'Home', mn: 'Нүүр', icon: House, exact: true },
  { to: `${BASE}/marketplace`, en: 'Marketplace', mn: 'Зах зээл', icon: Store },
  { to: `${BASE}/passes`, en: 'My passes', mn: 'Миний пасс', icon: Ticket },
  { to: `${BASE}/history`, en: 'History', mn: 'Түүх', icon: History },
] as const

const RouterLink = forwardRef<HTMLAnchorElement, AnchorHTMLAttributes<HTMLAnchorElement> & { href?: string }>(({ href, ...rest }, ref) => (
  <Link ref={ref} to={href ?? '#'} {...rest} />
))
RouterLink.displayName = 'RouterLink'

export type PassContext = { person: Person }

/** Signed-in B1Pass area: auth guard, glass top bar with tabs (desktop), bottom navigation (phone). Same shell as the B1Attend dashboard. */
export function PassShell() {
  const person = usePerson()
  if (!person) return <Navigate to="/login?next=/b1pass/dashboard" replace />
  if (!person.services.includes('b1pass')) return <NotActive />
  return <Dashboard person={person} />
}

/** Signed in, but this account never added B1Pass: no portal, only the way to add it. */
function NotActive() {
  const { tx } = useB1passLanguage()
  const theme = useB1passTheme()
  return (
    <div className="pw bp" data-theme={theme}>
      <div className="pw-blocked">
        <h1><ProductName name="B1Pass" /></h1>
        <p>{tx('B1Pass is not active on this account yet. Add it from your profile.', 'Энэ бүртгэлд B1Pass идэвхжээгүй байна. Профайлаасаа нэмнэ үү.')}</p>
        <div className="pw-actions"><Link className="bp-btn" to="/profile#services">{tx('Add a solution', 'Шийдэл нэмэх')}</Link></div>
      </div>
    </div>
  )
}

function Dashboard({ person }: { person: Person }) {
  const { tx } = useB1passLanguage()
  const theme = useB1passTheme()
  const location = useLocation()
  const pageMotion = usePageMotion()
  const path = location.pathname.replace(/\/$/, '')
  const current = NAV.find(item => ('exact' in item ? path === item.to : path === item.to || path.startsWith(`${item.to}/`)))?.to ?? null
  const textTabs = NAV.map(item => ({ value: item.to, href: item.to, label: tx(item.en, item.mn) }))
  const iconTabs = NAV.map(({ to, en, mn, icon: Icon }) => ({ value: to, href: to, label: tx(en, mn), icon: <Icon size={22} aria-hidden="true" /> }))
  useEffect(() => {
    document.title = `B1Pass | BioOne`
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    const before = { meta: meta?.content, html: document.documentElement.style.backgroundColor, body: document.body.style.backgroundColor }
    const page = theme === 'light' ? '#faf8f1' : '#14110a'
    if (meta) meta.content = page
    document.documentElement.style.backgroundColor = page
    document.body.style.backgroundColor = page
    return () => {
      if (meta && before.meta !== undefined) meta.content = before.meta
      document.documentElement.style.backgroundColor = before.html
      document.body.style.backgroundColor = before.body
    }
  }, [theme])
  useEffect(() => { window.scrollTo(0, 0) }, [location.pathname])
  const initials = person.name.split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase()
  return (
    <div className="pw bp" data-theme={theme}>
      <div className="pw-aurora" aria-hidden="true">
        <Aurora key={theme} colorStops={theme === 'light' ? STOPS : DARK_STOPS} lightMode={theme === 'light'} height={0.6} amplitude={1.05} blend={0.65}
          glow={0.75} speed={1.1} layers={2} brightness={theme === 'light' ? 1 : 1.05} mouseInteraction={false} />
      </div>
      <ProductNavbar current="b1pass" tone={theme} />
      <header className="pw-top">
        <Link to={`${BASE}/dashboard`} className="pw-brand" aria-label="B1Pass"><span><ProductName name="B1Pass" /></span></Link>
        <TabBar className="pw-tabs" aria-label="B1Pass" items={textTabs} value={current} link={RouterLink} />
        <div className="pw-top-end">
          <Link to={`${BASE}/demo-organizer`} className="pw-chip"><Store size={16} aria-hidden="true" /><span>{tx('Organizer demo', 'Зохион байгуулагч')}</span></Link>
          <Link to={`${BASE}/demo-gate`} className="pw-chip"><ScanLine size={16} aria-hidden="true" /><span>{tx('Demo gate', 'Demo хаалга')}</span></Link>
          <button type="button" className="pw-round" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            aria-label={tx(theme === 'dark' ? 'Light mode' : 'Dark mode', theme === 'dark' ? 'Гэрэлтэй горим' : 'Харанхуй горим')}>
            {theme === 'dark' ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
          </button>
          <Link to="/profile" className="pw-round pw-avatar" aria-label={tx('Account', 'Бүртгэл')}>{initials || '·'}</Link>
        </div>
      </header>
      <motion.main key={location.pathname} className="pw-page" {...pageMotion}>
        <Outlet context={{ person } satisfies PassContext} />
      </motion.main>
      <TabBar className="pw-bottom" aria-label="B1Pass" items={iconTabs} value={current} link={RouterLink} />
    </div>
  )
}
