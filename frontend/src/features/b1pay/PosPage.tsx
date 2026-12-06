import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useBackendMode } from './data/mode'
import { useB1payLanguage } from './i18n'
import { ModeBadge } from './ModeBadge'
import { PosTerminal } from './pos/PosTerminal'
import '../../shared/product-pages.css'
import './b1pay.css'
import { ProductName } from '../../shared/ProductName'

/** /demo-pos: the merchant side. A standalone terminal page, separate from the customer site. */
export function PosPage() {
  const { t } = useB1payLanguage()
  const mode = useBackendMode()
  return (
    <article className="service-page b1pay-app" data-product="B1Pay">
      <div className="container b1pay-shell pos-page">
        <header className="b1pay-bank-head">
          <div>
            <Link className="service-back" to="/b1pay"><ArrowLeft size={16} /><ProductName name="B1Pay" /></Link>
            <h1>{t('Demo POS')}</h1>
            <p className="b1pay-muted">{t('Merchant terminal. The customer shows a palm, then a face, then confirms the amount. The payment appears in their B1Pay history.')}</p>
          </div>
          <div className="b1pay-head-tools">
            <ModeBadge mode={mode} />
          </div>
        </header>
        <PosTerminal />
      </div>
    </article>
  )
}
