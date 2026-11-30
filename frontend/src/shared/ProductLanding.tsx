import { registrationLink } from '../features/account/registration'
import { useLanguage } from '../app/language'
import { Link, Outlet } from 'react-router-dom'
import { ArrowLeft, ArrowUpRight, Minus } from 'lucide-react'
import type { Product } from './product'
import { ProductGlyph } from './ProductGlyph'

export function ProductLanding({ product }: { product: Product }) {
  const { t } = useLanguage()
  const Icon = product.icon
  const register = registrationLink(product.path)
  return (
    <article>
      <header className="product-hero">
        <div className="container">
          <Link className="back-link" to="/#solutions">
            <ArrowLeft size={14} aria-hidden="true" /> {t("All solutions")}
          </Link>
          <div className="product-hero-grid">
            <div>
              <p className="eyebrow">{t(product.category)} {t("/ Product concept")}</p>
              <h1>{product.name}</h1>
              <p className="product-tagline">{t(product.tagline)}</p>
              <p className="lede">{t(product.description)}</p>
              <div className="hero-actions">
                {register !== '/register' && <Link className="btn btn-primary" to={register}>
                  {t("Register")} <ArrowUpRight size={15} aria-hidden="true" />
                </Link>}
                <Link className="btn btn-secondary" to="/technology">
                  {t("Explore the engine")}
                </Link>
              </div>
              <p className="product-status">
                <i aria-hidden="true" /> {t(product.status)}
              </p>
            </div>
            <div className="product-hero-art">
              <Icon className="product-icon" size={22} strokeWidth={1.2} aria-hidden="true" />
              <ProductGlyph name={product.name} />
            </div>
          </div>
        </div>
      </header>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <p className="eyebrow">{t("Capabilities")}</p>
              <h2>{t("What it does.")}</h2>
            </div>
            <p>
              {t("Three product-specific capabilities, all backed by the same recognition engine. The workflows differ. The signal layer does not.")}
            </p>
          </div>
          <div className="capability-grid">
            {product.capabilities.map((capability, index) => (
              <div className="capability" key={capability.title}>
                <span>0{index + 1}</span>
                <h3>{t(capability.title)}</h3>
                <p>{t(capability.text)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <p className="eyebrow">{t("Flow")}</p>
              <h2>{t("A day with")} {product.name}.</h2>
            </div>
            <p>
              {t("The sequence is deliberately short. Enrollment, a consented action and a bounded result. Everything else belongs to the application around it.")}
            </p>
          </div>
          <ol className="product-flow">
            {product.flow.map((step, index) => (
              <li className="flow-step" key={step.title}>
                <span>0{index + 1}</span>
                <h3>{t(step.title)}</h3>
                <p>{t(step.text)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="boundary">
            <div>
              <p className="eyebrow">{t("Prototype boundary")}</p>
              <h2>{t("What is real today.")}</h2>
            </div>
            <div>
              <p>{t(product.boundary)}</p>
              <ul>
                {product.boundaries.map((boundary) => (
                  <li key={boundary}>
                    <Minus size={14} aria-hidden="true" /> {t(boundary)}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <Outlet />

      <section className="section product-cta">
        <div className="container">
          <p className="eyebrow" style={{ justifyContent: 'center' }}>
            {t("Next")}
          </p>
          <h2>{t("See the signal behind")} {product.name}.</h2>
          <div className="hero-actions">
            <Link className="btn btn-primary" to="/technology/palm">
              {t("Explore palmprint")} <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
            <Link className="btn btn-secondary" to="/developers">
              {t("Build with BioOne")}
            </Link>
          </div>
        </div>
      </section>
    </article>
  )
}
