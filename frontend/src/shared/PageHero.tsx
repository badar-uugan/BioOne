import type { ReactNode } from 'react'

type PageHeroProps = {
  eyebrow: ReactNode
  title: ReactNode
  lede: string
  actions?: ReactNode
  children?: ReactNode
}

export function PageHero({ eyebrow, title, lede, actions, children }: PageHeroProps) {
  return (
    <section className="page-hero">
      <div className={`container page-hero-grid${children ? '' : ' single'}`}>
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h1>{title}</h1>
          <p className="lede">{lede}</p>
          {actions && <div className="hero-actions">{actions}</div>}
        </div>
        {children && <div className="page-hero-visual">{children}</div>}
      </div>
    </section>
  )
}
