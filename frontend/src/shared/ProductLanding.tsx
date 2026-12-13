import { Glass } from 'glisse'
import { PageBackdrop } from './SiteBackdrop'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { Link, Outlet } from 'react-router-dom'
import { useLanguage } from '../app/language'
import { registrationLink } from '../features/account/registration'
import type { Product } from './product'
import './product-pages.css'
import { ProductName } from './ProductName'

/** `translate` lets a product bring its own dictionary; it falls back to the site-wide one. */
export function ProductLanding({ product, translate }: { product: Product; translate?: (message: string) => string }) {
  const { t: siteT } = useLanguage()
  const t = translate ?? siteT
  return (
    <article className="service-page has-ascii" data-product={product.name}>
      <PageBackdrop product={product.name === 'B1Attend' ? 'attend' : 'pay'} />
      <div className="container service-layout">
        <header className="service-intro">
          <Glass className="service-back-glass"><Link className="service-back" to="/#solutions"><ArrowLeft size={16} />{t('All solutions')}</Link></Glass>
          <p className="service-name"><product.icon size={19} /><ProductName name={product.name} /></p>
          <h1>{t(product.tagline)}</h1>
          <p className="service-description">{t(product.description)}</p>
          <Link className="service-register" to={registrationLink(product.path)}>
            {t('Register')} <ArrowRight size={17} />
          </Link>
        </header>
        <Outlet />
      </div>
    </article>
  )
}
