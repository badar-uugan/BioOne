import { ArrowRight, CreditCard, Eye, Hand, Play, ScanFace, Waves } from 'lucide-react'
import type { ComponentProps } from 'react'
import { Link } from 'react-router-dom'
import { useLanguage } from '../../app/language'
import { activeProducts, futureProducts } from '../../app/products'
import BlurText from '../../components/BlurText'
import GradientASCII from '../../components/GradientASCII'
import { HeroBiometrics } from './HeroBiometrics'
import './home.css'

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
  ['Target recognition time', '< 500 ms'],
  ['Verification goal', 'Reliable'],
  ['B1Pay + B1ID', 'In one place'],
] as const

const researchTopics = [
  [Hand, 'Palm vein', 'Research into vein patterns beneath the palm.'],
  [ScanFace, '3D face', 'Research into facial depth and shape.'],
  [Eye, 'Iris recognition', 'Research into the texture of the iris.'],
] as const

function ProductArt({ payment }: { payment: boolean }) {
  return <div className={'solution-art ' + (payment ? 'wallet-art' : 'identity-art')} aria-hidden="true">
    {payment ? <div className="wallet-card"><CreditCard /><Waves /><b>B1Pay</b><i /></div> :
      <div className="identity-card"><ScanFace /><span /><i /><b>B1ID</b></div>}
  </div>
}

export function Home() {
  const { t } = useLanguage()
  return <div className="bio-home">
    <section className="intro-stage" data-enter aria-labelledby="intro-heading">
      <div className="intro-ascii" aria-hidden="true">
        <GradientASCII {...asciiStyle} shape="horizon" />
      </div>
      <div className="container intro-foreground">
        <div className="intro-layout">
          <div className="intro-text">
            <p className="intro-kicker">{t('RGB biometric platform')}</p>
            <h1 id="intro-heading">{t('Payments and attendance')} <em>{t('with biometrics.')}</em></h1>
            <p className="intro-summary">{t('Explore palm and face recognition for contactless payments with B1Pay and classroom attendance with B1ID.')}</p>
            <div className="intro-actions">
              <Link className="action-solid" to="/#solutions">{t('Explore solutions')} <ArrowRight size={17} aria-hidden="true" /></Link>
              <Link className="action-outline" to="/demo"><Play size={16} aria-hidden="true" />{t('Watch the demo')}</Link>
            </div>
          </div>
          <HeroBiometrics />
        </div>
        <dl className="platform-facts">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{t(label)}</dt>
              <dd><BlurText key={t(value)} text={t(value)} delay={85} distance={12} stepDuration={0.25} /></dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
    <section id="solutions" tabIndex={-1} className="solution-block" aria-labelledby="solutions-heading">
      <div className="section-ascii" aria-hidden="true">
        <GradientASCII {...asciiStyle} shape="pinch" dpr={1.25} />
      </div>
      <div className="container section-foreground">
        <h2 id="solutions-heading">{t('Solutions')}</h2>
        <div className="core-grid">
          {activeProducts.map(({ name, path, category, summary }) => {
            const pay = name === 'B1Pay'
            return <Link key={path} to={path} className={`core-card ${pay ? 'pay-card' : 'id-card'}`}>
              <div className="core-copy">
                <p className="core-category">{t(category)}</p>
                <h3>{name}</h3>
                <p>{t(summary)}</p>
                <span className="core-link">{t('Explore product')} <ArrowRight size={16} aria-hidden="true" /></span>
              </div>
              <ProductArt payment={pay} />
            </Link>
          })}
          {futureProducts.map(({ name, category, icon: Icon }) => (
            <article key={name} className="core-card future-card">
              <div className="core-copy">
                <p className="core-category">{t('Coming soon')}</p>
                <h3>{name}</h3>
                <p>{t(category)}</p>
              </div>
              <div className="solution-art" aria-hidden="true">
                <div className="future-art"><Icon size={28} /></div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
    <section className="research-section" aria-labelledby="research-heading">
      <div className="section-ascii" aria-hidden="true">
        <GradientASCII {...asciiStyle} shape="rise" dpr={1.25} />
      </div>
      <div className="container section-foreground">
        <header className="research-heading">
          <h2 id="research-heading">{t('Next-generation technologies')}</h2>
          <p>{t('Planned research')}</p>
        </header>
        <div className="research-topics">
          {researchTopics.map(([Icon, label, description]) => (
            <article key={label}>
              <Icon aria-hidden="true" />
              <h3>{t(label)}</h3>
              <p>{t(description)}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  </div>
}
