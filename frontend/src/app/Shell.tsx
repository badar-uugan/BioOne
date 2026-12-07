import { useLanguage } from './language'
import { useEffect, useLayoutEffect, useRef, useState, type AnchorHTMLAttributes } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { MotionConfig, motion, useReducedMotion } from 'motion/react'
import CardNav, { type CardNavItem } from '../components/CardNav'
import { BrandContent, Logo } from '../shared/Logo'
import { registrationLink } from '../features/account/registration'
import { activeProducts, products } from './products'
import { useSession } from '../features/b1pay/data/accounts'
import { useB1attendSession } from '../features/b1attend/data/auth'
import { ProductName } from '../shared/ProductName'

function NavLinkAdapter({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href?: string }) {
  if (!href || /^(?:[a-z]+:)?\/\//i.test(href) || href.startsWith('mailto:') || href.startsWith('tel:')) {
    return <a href={href} {...props}>{children}</a>
  }
  return <Link to={href} {...props}>{children}</Link>
}

const titles: Record<string, string> = {
  '/': 'Payments and attendance with your palm or face',
  '/register': 'Register',
  '/demo-pos': 'B1Pay POS',
  '/b1pay/demo-pos': 'B1Pay POS',
}

function Navigation() {
  const { language, setLanguage, t } = useLanguage()
  const nextLanguage = language === 'mn' ? 'en' : 'mn'
  const { pathname, hash } = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    if (!menuOpen) return
    if (!window.matchMedia('(max-width: 980px)').matches) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [menuOpen])

  const currentPath = pathname.toLowerCase().replace(/\/$/, '') || '/'
  const currentLink = currentPath === '/' && hash === '#solutions' ? '/#solutions' : currentPath

  const paySession = useSession()
  const attendSession = useB1attendSession()
  const hasPay = Boolean(paySession?.account.services.includes('b1pay'))
  const hasAttend = Boolean(attendSession) || Boolean(paySession?.account.services.includes('b1attend'))
  const dashboards = [
    ...(hasPay ? [{ name: 'B1Pay', href: '/b1pay/dashboard' }] : []),
    ...(hasAttend ? [{ name: 'B1Attend', href: '/b1attend/dashboard' }] : []),
  ]

  const ownEntries = [...activeProducts.map(product => `${product.path}/login`), '/b1pay/demo-pos']

  const items: CardNavItem[] = [
    {
      label: t('Explore'),
      links: [
        { label: t('Home'), href: '/', active: currentLink === '/' },
        { label: t('Solutions'), href: '/#solutions', active: currentLink === '/#solutions' },
        { label: t('Demo POS'), href: '/b1pay/demo-pos', active: currentLink === '/b1pay/demo-pos' },
      ],
    },
    {
      label: t('Products'),
      links: activeProducts.map((product) => ({
        label: product.name,
        content: <ProductName name={product.name} />,
        href: product.path,
        // Pages that have their own menu entry (sign in, demo POS) are highlighted there, not under "Products" as well.
        active: (currentLink === product.path || currentLink.startsWith(product.path + '/'))
          && !ownEntries.includes(currentLink),
      })),
    },
    dashboards.length
      ? {
        label: t('My account'),
        links: dashboards.map(({ name, href }) => ({
          label: name,
          content: <ProductName name={name} />,
          href,
          active: currentLink === href,
        })),
      }
      : {
        label: t('Sign in'),
        links: activeProducts.map((product) => ({
          label: product.name,
          content: <ProductName name={product.name} />,
          href: `${product.path}/login`,
          active: currentLink === `${product.path}/login`,
        })),
      },
  ]

  const languageSwitch = (
    <button
      className="language-switch"
      type="button"
      aria-label={nextLanguage === 'en' ? 'EN · Англи хэл рүү солих' : 'МН · Switch to Mongolian'}
      onClick={() => setLanguage(nextLanguage)}
    >
      {nextLanguage === 'en' ? 'EN' : 'МН'}
    </button>
  )

  return (
    <header className="nav-card">
      <CardNav
        logo={<BrandContent wordmarkOnly />}
        logoAlt={t('BioOne home')}
        logoHref="/"
        items={items}
        cta={dashboards.length
          ? { label: t('Dashboard'), href: dashboards[0].href }
          : pathname === '/register' ? undefined : {
            label: t('Register'),
            href: registrationLink(pathname),
          }}
        theme="dark"
        surface="glass"
        openOn="hover"
        cardEffect="fade"
        stagger={0.035}
        bounce={0.04}
        speed={1.2}
        cardHeight={0}
        maxWidth={800}
        menuLabel={false}
        intro={false}
        menuText={t('Menu')}
        closeText={t('Close')}
        openMenuLabel={t('Open menu')}
        closeMenuLabel={t('Close menu')}
        utility={languageSwitch}
        open={menuOpen}
        onOpenChange={setMenuOpen}
        linkComponent={NavLinkAdapter}
        ariaLabel={t('Primary')}
        className="bio-card-nav"
      />
    </header>
  )
}

function Footer() {
  const { t } = useLanguage()
  const { pathname } = useLocation()
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-top">
          <div className="footer-brand">
            <Logo wordmarkOnly />
            <p>{t('Biometrics for contactless payments and student attendance.')}</p>
          </div>
          <div className="footer-col">
            <p className="footer-label">{t("Products")}</p>
            {activeProducts.map((product) => (
              <Link key={product.path} to={product.path}>
                <ProductName name={product.name} />
              </Link>
            ))}
          </div>
          <div className="footer-col">
            <p className="footer-label">BioOne</p>
            <Link to="/">{t("Home")}</Link>
            <Link to="/#solutions">{t("Solutions")}</Link>
            <Link to="#privacy">{t("Privacy")}</Link>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© 2026 BioOne</span>
          <p id="privacy" tabIndex={-1}>{t('This prototype does not collect biometric samples or process real payments.')}</p>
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
    const product = products.find((item) => path === item.path || path.startsWith(item.path + '/'))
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
          key={pathname}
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
