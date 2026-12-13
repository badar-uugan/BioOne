import { forwardRef, useEffect, type AnchorHTMLAttributes } from 'react'
import { CalendarDays, ChartColumn, GraduationCap, House, LogOut, Moon, ScanLine, Settings as SettingsIcon, Sun } from 'lucide-react'
import { TabBar } from 'glisse'
import 'glisse/styles.css'
import { motion, useReducedMotion } from 'motion/react'
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom'
import Aurora from '../../../shared/Aurora'
import { ProductName } from '../../../shared/ProductName'
import { ProductNavbar } from '../../../shared/ProductNavbar'
import { endTeacherDemo, signOut, useB1attendSession, type B1attendSession } from '../data/auth'
import { setTheme, useB1attendTheme } from '../data/theme'
import { useB1attendLanguage as useLanguage } from '../i18n'
import { useAttendData } from './data'
import '../../b1pay/wallet/wallet.css'
import '../../../shared/product-pages.css'
import '../b1attend.css'
import './attend.css'

const BASE = '/b1attend/dashboard'
/** Emerald and mint: no yellow-green, so the background stays clean. */
const STOPS = ['#10b981', '#82cfad', '#bcebd9']
/** Dark mode: deep tones of the same colour, so white labels and the wordmark stay readable over the aurora. */
const DARK_STOPS = ['#0a4d37', '#0f7a55', '#0b5f43']
const NAV = [
  { to: BASE, label: 'Home', icon: House, exact: true },
  { to: `${BASE}/classes`, label: 'Classes', icon: GraduationCap },
  { to: `${BASE}/schedule`, label: 'Schedule', icon: CalendarDays },
  { to: `${BASE}/attendance`, label: 'Attendance', icon: ChartColumn },
  { to: `${BASE}/settings`, label: 'Settings', icon: SettingsIcon },
] as const

/** Glisse renders link tabs as plain anchors with an href; this hands them to the router so navigation stays client-side. */
const RouterLink = forwardRef<HTMLAnchorElement, AnchorHTMLAttributes<HTMLAnchorElement> & { href?: string }>(({ href, ...rest }, ref) => (
  <Link ref={ref} to={href ?? '#'} {...rest} />
))
RouterLink.displayName = 'RouterLink'

/** Signed-in B1Attend area for a student: auth guard, top bar with tabs (desktop), bottom navigation (phone) and the student's own numbers. */
export function AttendShell() {
  const session = useB1attendSession()
  const theme = useB1attendTheme()
  const { t } = useLanguage()
  // A teacher demo hides the student's own session. Opening the dashboard (for example from the hub) ends the demo and restores the account.
  const demoTeacher = session?.mode === 'demo' && session.role === 'teacher'
  useEffect(() => { if (demoTeacher) void endTeacherDemo() }, [demoTeacher])
  if (demoTeacher) return null
  if (!session) return <Navigate to="/login?from=b1attend" replace />
  // Teachers have no student dashboard: send them to the classroom view.
  if (session.role === 'teacher') return <Navigate to="/b1attend/demo-teacher" replace />
  if (!session.b1attendActive && session.mode === 'api') {
    return (
      <div className="pw ba" data-theme={theme}>
        <div className="pw-blocked">
          <h1><ProductName name="B1Attend" /></h1>
          <p>{t('Enroll a palm or face and give B1Attend consent before you can check in at the terminal.')}</p>
          <div className="pw-actions">
            <Link className="pw-btn" to="/register?enroll=b1attend">{t('Register palm and face')}</Link>
            <button className="pw-btn is-ghost" onClick={() => void signOut()}><LogOut size={16} />{t('Sign out')}</button>
          </div>
        </div>
      </div>
    )
  }
  return <Dashboard session={session} />
}

function Dashboard({ session }: { session: B1attendSession }) {
  const { t } = useLanguage()
  const theme = useB1attendTheme()
  const data = useAttendData(session)
  const location = useLocation()
  const reduce = useReducedMotion()
  const path = location.pathname.replace(/\/$/, '')
  const current = NAV.find(item => ('exact' in item ? path === item.to : path === item.to || path.startsWith(`${item.to}/`)))?.to ?? null
  const textTabs = NAV.map(({ to, label }) => ({ value: to, href: to, label: t(label) }))
  const iconTabs = NAV.map(({ to, label, icon: Icon }) => ({ value: to, href: to, label: t(label), icon: <Icon size={22} aria-hidden="true" /> }))
  // Paint the page and the browser's bars with the dashboard colour, so no black strip shows on phones.
  useEffect(() => {
    document.title = `${t('My dashboard')} | B1Attend | BioOne`
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    const before = { meta: meta?.content, html: document.documentElement.style.backgroundColor, body: document.body.style.backgroundColor }
    const page = theme === 'light' ? '#f0f6f2' : '#0a1712'
    if (meta) meta.content = theme === 'light' ? '#f0f6f2' : DARK_STOPS[0]
    document.documentElement.style.backgroundColor = page
    document.body.style.backgroundColor = page
    return () => {
      if (meta && before.meta !== undefined) meta.content = before.meta
      document.documentElement.style.backgroundColor = before.html
      document.body.style.backgroundColor = before.body
    }
  }, [theme, t])
  useEffect(() => { window.scrollTo(0, 0) }, [location.pathname])
  const initials = session.name.split(/\s+/).map(p => p[0]).slice(0, 2).join('').toUpperCase()
  return (
    <div className="pw ba" data-theme={theme}>
      <div className="pw-aurora" aria-hidden="true">
        <Aurora key={theme} colorStops={theme === 'light' ? STOPS : DARK_STOPS} lightMode={theme === 'light'} height={0.62} amplitude={1.1} blend={0.65}
          glow={0.8} speed={1.1} layers={2} brightness={theme === 'light' ? 1 : 1.05} mouseInteraction={false} />
      </div>
      <ProductNavbar current="b1attend" tone={theme} />
      <header className="pw-top">
        <Link to={BASE} className="pw-brand" aria-label="B1Attend"><span><ProductName name="B1Attend" /></span></Link>
        <TabBar className="pw-tabs" aria-label={t('B1Attend navigation')} items={textTabs} value={current} link={RouterLink} />
        <div className="pw-top-end">
          <Link to="/b1attend/demo-teacher" className="pw-chip"><ScanLine size={16} aria-hidden="true" /><span>{t('Teacher demo')}</span></Link>
          <button type="button" className="pw-round" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            aria-label={`${t('Appearance')}: ${t(theme === 'dark' ? 'Light' : 'Dark')}`} title={t(theme === 'dark' ? 'Light' : 'Dark')}>
            {theme === 'dark' ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
          </button>
          <Link to={`${BASE}/settings`} className="pw-round pw-avatar" aria-label={t('Settings')}>{initials || '·'}</Link>
        </div>
      </header>
      <motion.main key={location.pathname} className="pw-page" initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}>
        <Outlet context={{ session, data }} />
      </motion.main>
      <TabBar className="pw-bottom" aria-label={t('B1Attend navigation')} items={iconTabs} value={current} link={RouterLink} />
    </div>
  )
}
