import { useBackendMode } from './data/mode'
import { useB1payLanguage } from './i18n'
import { ModeBadge } from './ModeBadge'
import { PosTerminal } from './pos/PosTerminal'
import '../../shared/product-pages.css'
import './b1pay.css'
import { BackLink } from '../../shared/BackLink'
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
            <BackLink fallback="/b1pay"><ProductName name="B1Pay" /></BackLink>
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
