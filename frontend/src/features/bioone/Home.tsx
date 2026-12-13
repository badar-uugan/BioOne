import { ArrowDown, ArrowRight, CreditCard, Hand, HeartPulse, KeyRound, ScanFace, TicketCheck } from 'lucide-react'
import { useEffect, useRef, type ComponentProps, type ComponentType, type ReactNode } from 'react'
import { animate } from 'motion/mini'
import { useInView, useReducedMotion } from 'motion/react'
import { Link } from 'react-router-dom'
import { useLanguage } from '../../app/language'
import { activeProducts, demoProducts, futureProducts } from '../../app/products'
import AnimatedContent from '../../components/AnimatedContent'
import GradientASCII from '../../components/GradientASCII'
import { LazyOnView } from '../../shared/LazyOnView'
import { HeroBiometrics } from './HeroBiometrics'
import { ResearchCards } from './ResearchCards'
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

const facts = [
  ['Recognition methods', 'Palm and face'],
  ['Camera needed', 'Ordinary RGB camera'],
  ['What is stored', 'Numbers, not photos'],
] as const

const restingPose = 'translate3d(0px, 0px, 0px) rotateX(0deg) rotateY(0deg) rotateZ(0deg)'

function SolutionName({ name }: { name: string }) {
  return <h3><ProductName name={name} /></h3>
}

function ProductArt({ payment, icon: Icon, accessory }: { payment: boolean; icon: ComponentType<{ className?: string }>; accessory: ReactNode }) {
  const artRef = useRef<HTMLDivElement>(null)
  const pivotRef = useRef<HTMLDivElement>(null)
  const animationRef = useRef<ReturnType<typeof animate> | null>(null)
  const inView = useInView(artRef, { amount: 0.25 })
  const reducedMotion = useReducedMotion()

  useEffect(() => {
    const pivot = pivotRef.current
    if (reducedMotion || !pivot?.animate) return

    const poses = payment
      ? ['translate3d(4px, -15px, 16px) rotateX(-9deg) rotateY(25deg) rotateZ(9deg)',
        'translate3d(-3px, -5px, 3px) rotateX(4deg) rotateY(-8deg) rotateZ(-4deg)']
      : ['translate3d(-4px, -6px, 4px) rotateX(5deg) rotateY(10deg) rotateZ(5deg)',
        'translate3d(3px, -15px, 15px) rotateX(-12deg) rotateY(-24deg) rotateZ(-9deg)']

    const animation = animate(pivot, {
      transform: [restingPose, ...poses, restingPose],
    }, { autoplay: false, duration: payment ? 4.3 : 4.7, repeat: Infinity, ease: 'easeInOut' })
    animationRef.current = animation

    return () => {
      animation.cancel()
      animationRef.current = null
    }
  }, [payment, reducedMotion])

  useEffect(() => {
    if (inView && !reducedMotion) animationRef.current?.play()
    else animationRef.current?.pause()
  }, [inView, reducedMotion])

  return (
    <div ref={artRef} className="solution-art" aria-hidden="true">
      <div ref={pivotRef} className="solution-object-pivot">
        <div className="solution-object">
          <div className="solution-object-face">
            <Icon className="solution-object-symbol" />
            {accessory}
          </div>
        </div>
      </div>
    </div>
  )
}

export function Home() {
  const { t } = useLanguage()
  return <div className="bio-home">
    <section className="intro-stage" aria-labelledby="intro-heading">
      <div className="intro-ascii" aria-hidden="true">
        <GradientASCII {...asciiStyle} shape="horizon" />
      </div>
      <div className="container intro-foreground">
        <div className="intro-layout">
          <AnimatedContent className="intro-text" trigger="mount" distance={22} stagger={0.075} duration={0.65}>
            <h1 id="intro-heading">{t('Payments and attendance.')} <em>{t('With your palm or face.')}</em></h1>
            <p className="intro-summary">{t('BioOne is one account you open with your palm or face, using an ordinary camera. B1Pay is for contactless payments and B1Attend is for classroom attendance.')}</p>
            <div className="intro-actions">
              <Link className="action-outline" to="/#solutions">{t('Explore solutions')} <ArrowDown size={16} aria-hidden="true" /></Link>
              <Link className="action-solid" to="/register">{t('Register')} <ArrowRight size={17} aria-hidden="true" /></Link>
            </div>
            <Link className="intro-demo" to="/b1pay/demo-pos">{t('Try the demo POS')} <ArrowRight size={14} aria-hidden="true" /></Link>
          </AnimatedContent>
          <HeroBiometrics />
        </div>
        <AnimatedContent as="dl" className="platform-facts" distance={14} stagger={0.075} duration={0.55}>
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{t(label)}</dt>
              <dd>{t(value)}</dd>
            </div>
          ))}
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
        <AnimatedContent className="core-grid" distance={24} stagger={0.08} threshold={0.08} duration={0.65}>
          {activeProducts.map(({ name, path, category, summary }) => {
            const pay = name === 'B1Pay'
            return <Link key={path} to={path} className={`glass-card core-card ${pay ? 'pay-card' : 'id-card'}`}>
              <div className="core-copy">
                <p className="core-category">{t(category)}</p>
                <SolutionName name={name} />
                <p>{t(summary)}</p>
                <span className="core-link">{t('Explore product')} <ArrowRight size={16} aria-hidden="true" /></span>
              </div>
              <ProductArt payment={pay} icon={pay ? CreditCard : ScanFace} accessory={pay ? <Hand className="solution-object-palm" /> : <span className="solution-object-details" />} />
            </Link>
          })}
          {demoProducts.map(({ name, path, category, summary }) => {
            const care = name === 'B1Care'
            return (
              <Link key={path} to={path} className={`glass-card core-card ${care ? 'care-card' : 'pass-card'}`} data-tone={care ? 'red' : 'violet'}>
                <div className="core-copy">
                  <p className="core-category">{t(category)}</p>
                  <SolutionName name={name} />
                  <p>{t(summary)}</p>
                  <span className="core-link">{t('Explore product')} <ArrowRight size={16} aria-hidden="true" /></span>
                </div>
                <ProductArt payment={false} icon={care ? HeartPulse : TicketCheck} accessory={<span className="solution-object-details" />} />
              </Link>
            )
          })}
          {futureProducts.map(({ name, category, summary, status, icon, tone }, index) => (
            <article key={name} className="glass-card core-card future-card" data-tone={tone}>
              <div className="core-copy">
                <p className="core-category">{t(category)}</p>
                <SolutionName name={name} />
                <p>{t(summary)}</p>
                <span className="core-link core-soon">{t(status)}</span>
              </div>
              <ProductArt payment={index % 2 === 0} icon={icon}
                accessory={index % 2 === 0 ? <KeyRound className="solution-object-palm" /> : <span className="solution-object-details" />} />
            </article>
          ))}
        </AnimatedContent>
      </div>
    </section>
    <VectorExplainer background={<LazyOnView><GradientASCII {...asciiStyle} shape="pinch" dpr={1.25} /></LazyOnView>} />
    <ResearchCards background={<LazyOnView><GradientASCII {...asciiStyle} shape="rise" dpr={1.25} /></LazyOnView>} />
    <section className="home-cta" aria-labelledby="home-cta-heading">
      <div className="container">
        <AnimatedContent distance={18} duration={0.55}>
          <h2 id="home-cta-heading">{t('Try it, or open an account.')}</h2>
          <p>{t('The demo POS uses a demo wallet with fictional money. Registering creates one BioOne account; you choose which services to turn on.')}</p>
          <div className="home-cta-actions">
            <Link className="action-solid" to="/b1pay/demo-pos">{t('Try the demo POS')} <ArrowRight size={17} aria-hidden="true" /></Link>
            <Link className="action-outline" to="/register">{t('Register')}</Link>
          </div>
        </AnimatedContent>
      </div>
    </section>
  </div>
}
