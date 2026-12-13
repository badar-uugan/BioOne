import { Link } from 'react-router-dom'
import { Glass } from 'glisse'
import 'glisse/styles.css'
import { useLanguage } from '../app/language'
import { BrandContent } from './Logo'
import { NavActions } from './NavActions'
import './product-navbar.css'

/** The bar on the signed-in B1Pay and B1Attend pages: BioOne home in glass on the left, the three round buttons on the right. */
export function ProductNavbar({ current, tone }: { current: 'b1pay' | 'b1attend' | 'b1pass' | 'b1care'; tone: 'light' | 'dark' }) {
  const { t } = useLanguage()
  return (
    <div className="product-nav-wrap" style={{ colorScheme: tone }}>
      <nav className="product-nav" aria-label={t('Primary')}>
        <Glass className="product-nav-brand"><Link to="/" aria-label={t('BioOne home')}><BrandContent wordmarkOnly /></Link></Glass>
        <NavActions current={current} showLanguage={false} />
      </nav>
    </div>
  )
}
