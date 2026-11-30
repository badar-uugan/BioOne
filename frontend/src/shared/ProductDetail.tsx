import { useLanguage } from '../app/language'
import type { Product } from './product'

export function ProductDetail({ product }: { product: Product }) {
  const { t } = useLanguage()
  return (
    <section className="section product-detail">
      <div className="container">
        <div className="section-head">
          <div>
            <p className="eyebrow">{t("Product signals")}</p>
            <h2>{t("Designed around the moment.")}</h2>
          </div>
          <p>
            {t("The useful question is not whether a palm can be read. It is whether the moment of use becomes quieter, faster and easier to explain to the person standing there.")}
          </p>
        </div>
        <div className="signal-grid">
          {product.signals.map((signal, index) => (
            <div className="signal" key={signal}>
              <span>0{index + 1}</span>
              <p>{t(signal)}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
