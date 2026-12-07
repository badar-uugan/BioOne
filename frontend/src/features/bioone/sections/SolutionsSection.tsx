import { useLanguage } from '../../../app/language'
import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { products } from '../../../app/products'
import { ProductGlyph } from '../../../shared/ProductGlyph'
import { Reveal } from '../../../shared/Reveal'

const solutions = products.slice(0, 6)

const layout: Record<string, { span: string; card: string }> = {
  B1Pay: { span: 'span-7', card: 'pay' },
  B1Attend: { span: 'span-5', card: 'id' },
  B1Health: { span: 'span-4', card: 'health' },
  B1Access: { span: 'span-4', card: 'access' },
  B1Time: { span: 'span-4', card: 'time' },
  B1Dev: { span: 'span-12', card: 'dev' },
}

export function SolutionsSection() {
  const { t } = useLanguage()
  return (
    <section className="section" id="solutions" tabIndex={-1}>
      <div className="container">
        <Reveal>
          <div className="section-head">
            <div>
              <p className="eyebrow">
                <b>03</b> {t("/ Solutions")}
              </p>
              <h2>{t("One identity. Six surfaces.")}</h2>
            </div>
            <p>
              {t("Every BioOne product runs on the same recognition engine. The interface changes. The identity layer does not. Each card opens a product landing page.")}
            </p>
          </div>
        </Reveal>

        <div className="bento">
          {solutions.map((product, index) => {
            const item = layout[product.name] ?? { span: 'span-4', card: '' }
            return (
              <Reveal key={product.path} className={`bento-item ${item.span}`} delay={index * 0.05}>
                <Link className={`bento-card ${item.card}`} to={product.path}>
                  <span className="bento-top">
                    <span>0{index + 1}</span>
                    <span>{t(product.category)}</span>
                  </span>
                  <ProductGlyph name={product.name} className="bento-glyph" />
                  <span className="bento-body">
                    <h3>{product.name}</h3>
                    <p>{t(product.tagline)}</p>
                    <small>{t(product.status)}</small>
                  </span>
                  <span className="bento-arrow" aria-hidden="true">
                    <ArrowUpRight size={17} />
                  </span>
                </Link>
              </Reveal>
            )
          })}
        </div>

        <div className="tech-foot">
          <span>{t("The shared layer is B1Engine. The products are the surfaces.")}</span>
          <Link className="text-link" to="/b1engine">
            {t("Explore B1Engine")} <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  )
}
