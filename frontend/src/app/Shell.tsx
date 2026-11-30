import { useLanguage } from './language'
import { useEffect, useLayoutEffect, useRef, useState, type AnchorHTMLAttributes } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { MotionConfig, motion, useReducedMotion } from 'motion/react'
import CardNav, { type CardNavItem } from '../components/CardNav'
import { BrandContent, Logo } from '../shared/Logo'
import { registrationLink } from '../features/account/registration'
import { activeProducts, products } from './products'

function NavLinkAdapter({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href?: string }) {
  if (!href || /^(?:[a-z]+:)?\/\//i.test(href) || href.startsWith('mailto:') || href.startsWith('tel:')) {
    return <a href={href} {...props}>{children}</a>
  }
  return <Link to={href} {...props}>{children}</Link>
}

const titles: Record<string, string> = {
  '/': 'One identity. Endless possibilities.',
  '/technology': 'Technology',
  '/technology/palm': 'Palmprint recognition',
  '/technology/face': '2D face recognition preview',
  '/developers': 'Developers',
  '/about': 'About',
  '/register': 'Register',
  '/demo': 'Biometric demo',
}

function Navigation() {
  const { language, setLanguage, t } = useLanguage()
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

  const isCurrent = (to: string) => {
    const [path, anchor] = to.split('#')
    const destination = path || '/'
    return anchor ? pathname === destination && hash === `#${anchor}` : pathname === destination
  }

  const items: CardNavItem[] = [
    {
      label: t('Explore'),
      links: [
        { label: t('Home'), href: '/', active: isCurrent('/') },
        { label: t('Solutions'), href: '/#solutions', active: isCurrent('/#solutions') },
        { label: t('Technology'), href: '/technology', active: isCurrent('/technology') },
      ],
    },
    {
      label: t('Products'),
      links: activeProducts.map((product) => ({
        label: product.name,
        href: product.path,
        active: isCurrent(product.path),
      })),
    },
  ]

  const languageSwitch = (
    <div className="language-switch" role="group" aria-label={t('Language')}>
      {(['mn', 'en'] as const).map((option) => (
        <button key={option} type="button" lang={option}
          aria-label={option === 'mn' ? 'Монгол' : 'English'}
          aria-pressed={language === option} onClick={() => setLanguage(option)}>
          {option === 'mn' ? 'МН' : 'EN'}
        </button>
      ))}
    </div>
  )

  return (
    <header className="nav-card">
      <CardNav
        logo={<BrandContent wordmarkOnly />}
        logoAlt={t('BioOne home')}
        logoHref="/"
        items={items}
        cta={pathname === '/register' ? undefined : {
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
                {product.name}
              </Link>
            ))}
          </div>
          <div className="footer-col">
            <p className="footer-label">{t("Technology")}</p>
            <Link to="/technology">{t("Overview")}</Link>
            <Link to="/technology/palm">{t("Palmprint")}</Link>
            <Link to="/technology/face">{t("Face preview")}</Link>
          </div>
          <div className="footer-col">
            <p className="footer-label">{t("Company")}</p>
            <Link to="/about">{t("About")}</Link>
            <Link to="/developers">{t("Developers")}</Link>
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
  const { pathname, hash } = useLocation()
  const reduced = useReducedMotion()
  const main = useRef<HTMLElement>(null)

  useEffect(() => {
    const path = pathname.toLowerCase().replace(/\/$/, '') || '/'
    const product = products.find((item) => item.path === path)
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
  }, [pathname, hash, reduced])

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
