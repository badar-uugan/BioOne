import { Glass } from 'glisse'
import { PageBackdrop } from './SiteBackdrop'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ProductName } from './ProductName'
import './product-pages.css'
import './minimal-landing.css'

type Action = { to: string; label: string }
type Props = {
  tone: 'pass' | 'care'
  name: string
  icon: LucideIcon
  back: string
  tagline: string
  description: string
  registerLabel: string
  registerTo: string
  panel: {
    title: string
    badge: string
    benefits: { icon: LucideIcon; title: string; text: string }[]
    primary: Action
    secondary?: Action
    demos: { icon: LucideIcon; to: string; title: string; text: string }[]
    foot: string
  }
}

/** The product page layout B1Pay and B1Attend use: intro on the left, one panel on the right. B1Pass and B1Care share it here. */
export function MinimalLanding({ tone, name, icon: Icon, back, tagline, description, registerLabel, registerTo, panel }: Props) {
  return (
    <article className="service-page has-ascii" data-product={name} data-tone={tone}>
      <PageBackdrop product={tone} />
      <div className="container service-layout">
        <header className="service-intro">
          <Glass className="service-back-glass"><Link className="service-back" to="/#solutions"><ArrowLeft size={16} aria-hidden="true" />{back}</Link></Glass>
          <p className="service-name"><Icon size={19} aria-hidden="true" /><ProductName name={name} /></p>
          <h1>{tagline}</h1>
          <p className="service-description">{description}</p>
          <Link className="service-register" to={registerTo}>{registerLabel} <ArrowRight size={17} aria-hidden="true" /></Link>
        </header>
        <section className="service-panel ml-panel" aria-labelledby={`ml-${tone}`}>
          <div className="panel-bar"><span>{panel.title}</span><span>{panel.badge}</span></div>
          <div className="panel-body">
            <h2 id={`ml-${tone}`} className="sr-only">{panel.title}</h2>
            <ul className="ml-benefits">
              {panel.benefits.map(({ icon: BenefitIcon, title, text }) => (
                <li key={title}><BenefitIcon size={20} aria-hidden="true" /><span><strong>{title}</strong><small>{text}</small></span></li>
              ))}
            </ul>
            <div className="ml-cta">
              <Link className="panel-action" to={panel.primary.to}>{panel.primary.label} <ArrowRight size={16} aria-hidden="true" /></Link>
              {panel.secondary && <Link className="ml-outline" to={panel.secondary.to}>{panel.secondary.label}</Link>}
            </div>
            {panel.demos.map(({ icon: DemoIcon, to, title, text }) => (
              <Link key={to} className="ml-demo" to={to}>
                <DemoIcon size={18} aria-hidden="true" />
                <span><strong>{title}</strong><small>{text}</small></span>
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            ))}
          </div>
          <p className="panel-foot">{panel.foot}</p>
        </section>
      </div>
    </article>
  )
}
