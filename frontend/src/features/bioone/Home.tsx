import { ArrowDown, ArrowRight, Nfc, Hand, HeartPulse, ScanFace, Star } from 'lucide-react'
import { useEffect, useRef, type ComponentProps, type PointerEvent } from 'react'
import { inView } from 'motion'
import { Link } from 'react-router-dom'
import { useLanguage } from '../../app/language'
import { solutions } from '../../app/products'
import AnimatedContent from '../../components/AnimatedContent'
import BlurText from '../../components/BlurText'
import GradientASCII from '../../components/GradientASCII'
import { LazyOnView } from '../../shared/LazyOnView'
import { HeroBiometrics } from './HeroBiometrics'
import { ResearchCards } from './ResearchCards'
import { useSession } from '../b1pay/data/accounts'
import { Everyday } from './Everyday'
import { VectorExplainer } from './sections/VectorExplainer'
import './home.css'
import { ProductName } from '../../shared/ProductName'

const asciiStyle = {
  colors: ['#1e3fd8', '#f6f8ff', '#a5d8ff', '#38bdf8'],
  characters: ' =+xX0S8#@',
  cellSize: 18,
  density: 0.8,
  glyphOpacity: 0.85,
  glow: 0.2,
  flicker: 0.06,
  flow: 0.5,
  speed: 0.65,
  gradientOpacity: 0.9,
  grain: 0.08,
  mouseInteraction: false,
  clickEffect: 'none',
} satisfies ComponentProps<typeof GradientASCII>

/** Feeds the card's glow and tilt with the mouse position (touch and pen are left alone). */
const pointerCard = {
  onPointerMove(event: PointerEvent<HTMLElement>) {
    if (event.pointerType !== 'mouse' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const box = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - box.left) / box.width
    const y = (event.clientY - box.top) / box.height
    const style = event.currentTarget.style
    style.setProperty('--px', `${x * 100}%`)
    style.setProperty('--py', `${y * 100}%`)
    style.setProperty('--mx', String((x - 0.5) * 2))
    style.setProperty('--my', String((y - 0.5) * 2))
  },
  onPointerLeave(event: PointerEvent<HTMLElement>) {
    event.currentTarget.style.removeProperty('--mx')
    event.currentTarget.style.removeProperty('--my')
  },
}

function ProductArt({ name }: { name: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const art = ref.current
    if (!art) return
    return inView(art, () => {
      art.dataset.visible = 'true'
      return () => { art.dataset.visible = 'false' }
    }, { amount: 0.3 })
  }, [])
  return (
    <div ref={ref} className="solution-art" aria-hidden="true">
      <div className="solution-float">
        <div className="solution-object">
          <div className="solution-face">
            <svg viewBox="0 0 180 112" fill="none" stroke="currentColor" strokeLinecap="round">
              <g opacity=".22" strokeWidth=".7">
                {Array.from({ length: 19 }, (_, i) => (
                  <path key={i} d={`M-10 ${60 + 4*i} C68 ${146 + i} 98 ${-20 + 8*i} 194 ${12 + 5*i}`} />
                ))}
              </g>
              {name === 'B1Pay' && <>
                <rect x="16" y="38" width="32" height="24" rx="5" fill="currentColor" />
                <path d="M16 46h9l5-8m-14 16h9l5 8m18-16h-9l-5-8m14 16h-9l-5 8M25 46v8m14-8v8" stroke="var(--ink)" />
                <Nfc x="54" y="39" width="21" height="21" />
                <Hand x="136" y="14" width="28" height="28" />
                <path d="M18 87h87" strokeWidth="5" strokeDasharray="0.5 8" />
              </>}
              {name === 'B1Attend' && <>
                <rect x="68" y="10" width="44" height="6" rx="3" fill="var(--ink)" strokeOpacity=".5" />
                <ScanFace x="16" y="33" width="49" height="49" strokeWidth="1.4" />
                <path d="M82 42h73m-73 14h48" strokeWidth="5" />
                <path d="M82 74h58m-58 8h42" opacity=".65" strokeWidth="3" />
                <path className="id-scan" d="M13 33h55" strokeWidth="2" />
              </>}
              {name === 'B1Pass' && <>
                <Star x="36" y="29" width="54" height="54" fill="currentColor" strokeWidth="1" />
                <path d="M124 12v88" strokeDasharray="3 5" strokeWidth="2" />
                <path d="M151 22v68" strokeWidth="24" strokeDasharray="2 2 4 2 1 3 2 1 3 2" strokeLinecap="butt" />
              </>}
              {name === 'B1Care' && <>
                <path d="M31 18v26M18 31h26" strokeWidth="10" />
                <HeartPulse x="118" y="13" width="43" height="43" strokeWidth="1.6" />
                <path className="care-trace" d="M0 79h48l7-10 9 18 12-38 12 50 9-20h83" pathLength="1" strokeWidth="3" strokeLinejoin="round" />
              </>}
            </svg>
          </div>
        </div>
      </div>
    </div>
  )
}

export function Home() {
  const { t, language } = useLanguage()
  const mn = language === 'mn'
  // Signing in lands here, so an account holder is offered their solutions instead of a second registration.
  const signedIn = Boolean(useSession()?.account)
  const account = signedIn ? { to: '/profile#services', label: mn ? 'Миний шийдлүүд' : 'My solutions' } : { to: '/register', label: t('Register') }
  return <div className="bio-home">
    <section className="intro-stage" aria-labelledby="intro-heading">
      <div className="intro-ascii" aria-hidden="true">
        <GradientASCII {...asciiStyle} shape="horizon" />
      </div>
      <div className="container intro-foreground">
        <div className="intro-layout">
          <AnimatedContent className="intro-text" trigger="mount" distance={22} stagger={0.075} duration={0.65}>
            <h1 id="intro-heading" key={language}>
              <BlurText as="span" text={mn ? 'Нэг бүртгэл.' : 'One account.'} delay={85} distance={8} stepDuration={0.23} />
              <em><BlurText as="span" text={mn ? 'Дөрвөн шийдэл.' : 'Four solutions.'} delay={145} distance={12} stepDuration={0.32} /></em>
            </h1>
            <p className="intro-summary">{mn
              ? 'BioOne энгийн камераар таны алганы хээ, нүүрийг танина. Та төлбөрөө төлж, ирцээ бүртгүүлж, тоглолтод нэвтэрч, эмнэлэгт бүртгүүлнэ.'
              : 'BioOne uses an ordinary camera to recognize your palmprint and face. Pay, mark attendance, enter events and check in at the clinic.'}</p>
            <div className="intro-actions">
              <Link className="action-outline" to="/#solutions">{t('Explore solutions')} <ArrowDown size={16} aria-hidden="true" /></Link>
              <Link className="action-solid" to={account.to}>{account.label} <ArrowRight size={17} aria-hidden="true" /></Link>
            </div>
          </AnimatedContent>
          <HeroBiometrics />
        </div>
        <AnimatedContent as="dl" className="platform-facts" distance={20} stagger={0.13} duration={0.7} threshold={0.05}>
          <div>
            <dt>{t('Recognition methods')}</dt>
            <dd>{mn ? 'Алганы хээ, нүүрний төрх' : 'Palmprint and face'}</dd>
          </div>
          <div>
            <dt>{t('Camera needed')}</dt>
            <dd>{t('Ordinary RGB camera')}</dd>
          </div>
          <div>
            <dt>{mn ? 'Нүүр илрүүлэх дундаж хугацаа' : 'Mean face detection time'}</dt>
            {/* research/results/face/report.json — YuNet detection only, 80 CPU samples. */}
            <dd>{mn ? '4.73 мс' : '4.73 ms'} <small>YuNet · CPU · LFW 640 px</small></dd>
          </div>
        </AnimatedContent>
      </div>
    </section>
    <section id="solutions" tabIndex={-1} className="solution-block" aria-labelledby="solutions-heading">
      <div className="section-ascii" aria-hidden="true">
        <LazyOnView><GradientASCII {...asciiStyle} shape="pinch" dpr={1.25} /></LazyOnView>
      </div>
      <div className="container section-foreground">
        <AnimatedContent distance={18} duration={0.55}>
          <h2 id="solutions-heading">{t('Solutions')}</h2>
        </AnimatedContent>
        <AnimatedContent className="core-grid" distance={32} scale={0.97} stagger={0.09} threshold={0.08} duration={0.75}>
          {solutions.map(({ name, path, category, summary }) => (
            <Link key={path} to={path} className="glass-card core-card" data-product={name} {...pointerCard}>
              <div className="core-copy">
                <p className="core-category">{t(category)}</p>
                <h3><ProductName name={name} /></h3>
                <p>{t(summary)}</p>
                <span className="core-link">{t('Explore product')} <ArrowRight size={16} aria-hidden="true" /></span>
              </div>
              <ProductArt name={name} />
            </Link>
          ))}
        </AnimatedContent>
      </div>
    </section>
    <Everyday />
    <VectorExplainer background={<LazyOnView><GradientASCII {...asciiStyle} shape="pinch" dpr={1.25} /></LazyOnView>} />
    <ResearchCards background={<LazyOnView><GradientASCII {...asciiStyle} shape="rise" dpr={1.25} /></LazyOnView>} />
    <section className="home-cta" aria-labelledby="home-cta-heading">
      <div className="container">
        <AnimatedContent distance={18} duration={0.55}>
          <h2 id="home-cta-heading">{signedIn ? (mn ? 'Одоо туршиж үзээрэй.' : 'Now try it.') : t('Try it, or open an account.')}</h2>
          <p>{signedIn ? (mn ? 'Demo POS дээр алга эсвэл нүүрээрээ төлж үзээрэй. Хэтэвчний мөнгө зохиомол.' : 'Pay at the demo POS with your palm or face. The wallet money is fictional.') : t('The demo POS uses a demo wallet with fictional money. Registering creates one BioOne account; you choose which services to turn on.')}</p>
          <div className="home-cta-actions">
            <Link className="action-solid" to="/b1pay/demo-pos">{t('Try the demo POS')} <ArrowRight size={17} aria-hidden="true" /></Link>
            <Link className="action-outline" to={account.to}>{account.label}</Link>
          </div>
        </AnimatedContent>
      </div>
    </section>
  </div>
}
