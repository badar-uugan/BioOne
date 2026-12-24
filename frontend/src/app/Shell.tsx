import { useLanguage } from './language'
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type AnchorHTMLAttributes, type ReactNode } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'motion/react'
import { ArrowUpRight, ChevronDown, Cpu, Globe, GraduationCap, PlayCircle, HeartPulse, House, LayoutGrid, ScanLine, Stethoscope, TicketCheck, Wallet, Workflow } from 'lucide-react'
import { LazyOnView } from '../shared/LazyOnView'
import CardNav, { type CardNavItem } from '../components/CardNav'
import { registrationLink } from '../features/account/registration'
import { useSession } from '../features/b1pay/data/accounts'
import { useB1attendSession } from '../features/b1attend/data/auth'
import { NavActions } from '../shared/NavActions'
import { BrandContent, Logo } from '../shared/Logo'
import { solutions as allSolutions } from './products'
import { ProductName } from '../shared/ProductName'

const Aurora = lazy(() => import('../shared/Aurora'))

const titles: Record<string, string> = {
  '/': 'Payments and attendance with your palm or face',
  '/register': 'Register',
  '/login': 'Sign in',
  '/profile': 'Profile',
  '/profile/biometrics': 'Biometrics and security',
  '/demo-pos': 'B1Pay POS',
  '/b1pay/demo-pos': 'B1Pay POS',
  '/b1attend/demo-teacher': 'B1Attend teacher demo',
}

function NavLinkAdapter({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href?: string }) {
  if (!href || /^(?:[a-z]+:)?\/\//i.test(href) || href.startsWith('mailto:') || href.startsWith('tel:')) return <a href={href} {...props}>{children}</a>
  return <Link to={href} {...props}>{children}</Link>
}

const subscribeWide = (notify: () => void) => {
  const query = window.matchMedia('(min-width: 981px)')
  query.addEventListener('change', notify)
  return () => query.removeEventListener('change', notify)
}
const useWideScreen = () => useSyncExternalStore(subscribeWide, () => window.matchMedia('(min-width: 981px)').matches, () => true)

/** A menu row: a small icon (in the product colour) and the name. */
const row = (icon: ReactNode, label: string, tone?: string) => (
  <span className="nav-row"><span className="nav-row-icon" data-tone={tone} aria-hidden="true">{icon}</span>{label}</span>
)

type Solution = { id: 'pay' | 'attend' | 'pass' | 'care'; name: string; text: string; icon: ReactNode; href: string; demo: string }

/** Phone: "Explore" is one collapsed dropdown. */
function PhoneExplore({ label, links, onGo }: { label: string; links: { label: string; href: string; icon: ReactNode }[]; onGo: () => void }) {
  const [open, setOpen] = useState(false)
  const reduced = useReducedMotion()
  return (
    <div className={`nav-acc-item${open ? ' is-open' : ''}`}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(value => !value)}>
        <span className="nav-acc-text"><strong>{label}</strong></span>
        <ChevronDown size={18} aria-hidden="true" />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div className="nav-acc-clip" initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1, transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] } }}
            exit={{ height: 0, opacity: 0, transition: { duration: 0.2 } }}>
            <ul className="nav-acc-list">
              {links.map(link => <li key={link.href}><Link to={link.href} onClick={onGo}>{row(link.icon, link.label)}</Link></li>)}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/** Phone: each solution opens to "Learn more" and "Demo", side by side. */
function PhoneSolutions({ solutions, learn, onGo }: { solutions: Solution[]; learn: string; onGo: () => void }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const reduced = useReducedMotion()
  return (
    <div className="nav-acc">
      {solutions.map(item => {
        const isOpen = openId === item.id
        return (
          <div key={item.id} className={`nav-acc-item is-${item.id}${isOpen ? ' is-open' : ''}`}>
            <button type="button" aria-expanded={isOpen} onClick={() => setOpenId(isOpen ? null : item.id)}>
              <span className="nav-acc-icon" aria-hidden="true">{item.icon}</span>
              <span className="nav-acc-text"><strong>{item.name}</strong><small>{item.text}</small></span>
              <ChevronDown size={18} aria-hidden="true" />
            </button>
            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.div className="nav-acc-clip" initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1, transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] } }}
                  exit={{ height: 0, opacity: 0, transition: { duration: 0.2 } }}>
                  <div className="nav-acc-body">
                    <Link to={item.href} className="is-learn" onClick={onGo}>{learn}<ArrowUpRight size={14} aria-hidden="true" /></Link>
                    <Link to={item.demo} className="is-demo" onClick={onGo}><PlayCircle size={16} aria-hidden="true" />Demo</Link>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )
      })}
    </div>
  )
}

/** Desktop: the React Bits card nav (menu button left, logo centre, sign in and register right, opens on click, three cards).
 *  On a phone the same card nav stacks its cards. */
function DesktopNav({ wide }: { wide: boolean }) {
  const { language, setLanguage, t } = useLanguage()
  const { pathname, hash } = useLocation()
  const paySession = useSession()
  const attendSession = useB1attendSession()
  const signedIn = Boolean(paySession?.account || attendSession?.role === 'student')
  const currentPath = pathname.toLowerCase().replace(/\/$/, '') || '/'
  const currentLink = currentPath === '/' && hash ? `/${hash}` : currentPath
  const size = 18
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  // The phone menu covers the page, so the page behind it does not scroll.
  useEffect(() => {
    if (!open || wide) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previous }
  }, [open, wide])

  const items: CardNavItem[] = [
    {
      label: t('Explore'),
      description: t('One identity. Endless possibilities.'),
      links: [
        { label: t('Home'), href: '/', active: currentLink === '/', content: row(<House size={size} />, t('Home')) },
        { label: t('Solutions'), href: '/#solutions', active: currentLink === '/#solutions', content: row(<LayoutGrid size={size} />, t('Solutions')) },
        { label: t('How does it work?'), href: '/#how-it-works', active: currentLink === '/#how-it-works', content: row(<Workflow size={size} />, t('How does it work?')) },
        { label: t('Next-generation technology'), href: '/#next-technology', active: currentLink === '/#next-technology', content: row(<Cpu size={size} />, t('Next-generation technology')) },
      ],
    },
    {
      label: t('Solutions'),
      description: t('Your everyday services.'),
      links: [
        { label: 'B1Pay', href: '/b1pay', active: currentLink === '/b1pay', content: row(<Wallet size={size} />, 'B1Pay', 'pay') },
        { label: 'B1Pass', href: '/b1pass', active: currentLink === '/b1pass', content: row(<TicketCheck size={size} />, 'B1Pass', 'pass') },
        { label: 'B1Attend', href: '/b1attend', active: currentLink === '/b1attend', content: row(<GraduationCap size={size} />, 'B1Attend', 'attend') },
        { label: 'B1Care', href: '/b1care', active: currentLink === '/b1care', content: row(<HeartPulse size={size} />, 'B1Care', 'care') },
      ],
    },
    {
      label: 'Live Demo',
      description: t('Try BioOne for real.'),
      links: [
        { label: t('Demo POS'), href: '/b1pay/demo-pos', active: currentLink === '/b1pay/demo-pos', content: row(<ScanLine size={size} />, t('Demo POS'), 'pay') },
        { label: t('Organizer demo'), href: '/b1pass/demo-organizer', active: currentLink.startsWith('/b1pass/demo-organizer'), content: row(<TicketCheck size={size} />, t('Organizer demo'), 'pass') },
        { label: t('Teacher demo'), href: '/b1attend/demo-teacher', active: currentLink === '/b1attend/demo-teacher', content: row(<GraduationCap size={size} />, t('Teacher demo'), 'attend') },
        { label: t('Doctor demo'), href: '/b1care/demo-doctor', active: currentLink.startsWith('/b1care/demo-doctor'), content: row(<Stethoscope size={size} />, t('Doctor demo'), 'care') },
      ],
    },
  ]

  const exploreLinks = [
    { label: t('Home'), href: '/', icon: <House size={size} /> },
    { label: t('Solutions'), href: '/#solutions', icon: <LayoutGrid size={size} /> },
    { label: t('How does it work?'), href: '/#how-it-works', icon: <Workflow size={size} /> },
    { label: t('Next-generation technology'), href: '/#next-technology', icon: <Cpu size={size} /> },
  ]
  const solutions: Solution[] = [
    { id: 'pay', name: 'B1Pay', text: t('Biometric payments'), icon: <Wallet size={20} />, href: '/b1pay', demo: '/b1pay/demo-pos' },
    { id: 'pass', name: 'B1Pass', text: t('Tickets and memberships'), icon: <TicketCheck size={20} />, href: '/b1pass', demo: '/b1pass/demo-organizer' },
    { id: 'attend', name: 'B1Attend', text: t('Class attendance'), icon: <GraduationCap size={20} />, href: '/b1attend', demo: '/b1attend/demo-teacher' },
    { id: 'care', name: 'B1Care', text: t('Health services'), icon: <HeartPulse size={20} />, href: '/b1care', demo: '/b1care/demo-doctor' },
  ]
  const phoneItems: CardNavItem[] = [
    { label: t('Explore'), links: [], hideHead: true, className: 'nav-phone-card', node: <PhoneExplore label={t('Explore')} links={exploreLinks} onGo={close} /> },
    { label: t('Solutions'), links: [], hideHead: true, className: 'nav-phone-card', node: <PhoneSolutions solutions={solutions} learn={t('Learn more')} onGo={close} /> },
  ]

  return (
    <>
    <header className="nav-card">
      <CardNav
        logo={<BrandContent wordmarkOnly />}
        logoAlt={t('BioOne home')}
        logoHref="/"
        items={wide ? items : phoneItems}
        forceNarrow={!wide}
        open={open}
        onOpenChange={setOpen}
        menuLabel={wide}
        menuActions={signedIn ? undefined : (
          <div className="nav-phone-actions">
            <Link to="/login" className="nav-signin" onClick={close}>{t('Sign in')}</Link>
            <Link to={registrationLink(pathname)} className="nav-register" onClick={close}>{t('Register')}<ArrowUpRight size={16} aria-hidden="true" /></Link>
          </div>
        )}
        cta={signedIn || pathname === '/register' ? undefined : { label: t('Register'), href: registrationLink(pathname) }}
        theme="dark"
        surface="glass"
        openOn="click"
        cardEffect="rise"
        stagger={0.06}
        bounce={0.08}
        speed={1}
        cardHeight={0}
        maxWidth={960}
        intro={false}
        menuText={t('Menu')}
        closeText={t('Close')}
        openMenuLabel={t('Open menu')}
        closeMenuLabel={t('Close menu')}
        utility={signedIn
          ? (wide ? <span className="nav-actions-dark" data-theme="dark"><NavActions showLanguage={false} /></span> : undefined)
          : wide ? <Link className="nav-signin" to="/login">{t('Sign in')}</Link> : undefined}
        footer={(
          <>
            <span className="nav-lang-label"><Globe size={18} aria-hidden="true" />{t('Language')}</span>
            <span className="nav-lang-pills" role="group" aria-label={t('Language')}>
              <button type="button" aria-pressed={language === 'mn'} onClick={() => setLanguage('mn')}>MN</button>
              <button type="button" aria-pressed={language === 'en'} onClick={() => setLanguage('en')}>EN</button>
            </span>
          </>
        )}
        linkComponent={NavLinkAdapter}
        ariaLabel={t('Primary')}
        className="bio-card-nav"
      />
    </header>
    {/* On a phone the account buttons sit in a vertical dock at the right edge, in reach of the right thumb. */}
    {!wide && signedIn && !open && <div className="nav-dock nav-actions-dark" data-theme="dark"><NavActions showLanguage={false} /></div>}
    </>
  )
}

function Navigation() {
  const wide = useWideScreen()
  return <DesktopNav wide={wide} />
}

function Footer() {
  const { t } = useLanguage()
  const { pathname } = useLocation()
  return (
    <footer className="footer">
      {pathname === '/' && (
        <div className="footer-aurora" aria-hidden="true">
          <LazyOnView>
            <Suspense fallback={null}>
              <Aurora direction="bottom" height={0.45} colorStops={['#0d2c96', '#1a48cc', '#0f5cab']} brightness={0.8} blend={0.65} layers={2} dpr={1} mouseInteraction={false} />
            </Suspense>
          </LazyOnView>
        </div>
      )}
      <div className="container">
        <div className="footer-top">
          <div className="footer-brand">
            <Logo wordmarkOnly />
            <p>{t('Biometrics for payments, attendance, event entry and clinic check-in.')}</p>
          </div>
          <div className="footer-col">
            <p className="footer-label">{t("Products")}</p>
            {allSolutions.map((product) => (
              <Link key={product.path} to={product.path}>
                <ProductName name={product.name} />
              </Link>
            ))}
          </div>
          <div className="footer-col">
            <p className="footer-label">BioOne</p>
            <Link to="/">{t("Home")}</Link>
            <Link to="/#solutions">{t("Solutions")}</Link>
            <Link to="/b1pay/demo-pos">{t("Demo POS")}</Link>
            <Link to="#privacy">{t("Privacy")}</Link>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© 2026 BioOne</span>
          <p id="privacy" tabIndex={-1}>{t('Demo prototype: money, classes, events and the clinic are fictional. Palm and face are kept as templates for matching only.')}</p>
          {pathname === '/' && <a href="/art/model-credits.txt">{t('3D model credits')}</a>}
        </div>
      </div>
    </footer>
  )
}

export function Shell() {
  const { t } = useLanguage()
  const { pathname, hash, key } = useLocation()
  const anchorNavigationKey = hash ? key : null
  const reduced = useReducedMotion()
  const main = useRef<HTMLElement>(null)

  useEffect(() => {
    const path = pathname.toLowerCase().replace(/\/$/, '') || '/'
    const product = allSolutions.find((item) => path === item.path || path.startsWith(item.path + '/'))
    document.title = `${t(titles[path] ?? product?.name ?? 'Page not found')} | BioOne`
  }, [pathname, t])

  useLayoutEffect(() => {
    if (hash) {
      const id = hash.slice(1)
      const timer = window.setTimeout(() => {
        const target = document.getElementById(id)
        if (!target) return
        target.focus({ preventScroll: true })
        target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
      }, 90)
      return () => window.clearTimeout(timer)
    }
    window.scrollTo(0, 0)
    const timer = window.setTimeout(() => main.current?.focus({ preventScroll: true }), 40)
    return () => window.clearTimeout(timer)
  }, [pathname, hash, anchorNavigationKey, reduced])

  return (
    <MotionConfig reducedMotion="user">
      <a className="skip-link" href="#main">
        {t("Skip to content")}
      </a>
      <div className="site-shell">
      <Navigation />
      <main id="main" ref={main} tabIndex={-1} className="site-main">
        <motion.div
          key={pathname.startsWith('/profile') ? '/profile' : pathname} // the account pages share one frame, so switching tabs keeps it
          initial={pathname === '/' || reduced ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        >
          <Outlet />
        </motion.div>
      </main>
      <Footer />
      </div>
    </MotionConfig>
  )
}
