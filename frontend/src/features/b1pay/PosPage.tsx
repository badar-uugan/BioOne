import { ArrowLeft, RotateCcw } from 'lucide-react'
import { Link } from 'react-router-dom'
import { usePayClient } from './data/client'
import { resetPayDemo } from './data/demo'
import { useB1payLanguage } from './i18n'
import { ModeBadge } from './ModeBadge'
import { PosTerminal } from './pos/PosTerminal'
import '../../shared/product-pages.css'
import './b1pay.css'

/** /demo-pos: the merchant side. A standalone terminal page, separate from the customer site. */
export function PosPage() {
  const { t } = useB1payLanguage()
  const client = usePayClient()
  return (
    <article className="service-page b1pay-app" data-product="B1Pay">
      <div className="container b1pay-shell">
        <header className="b1pay-bank-head">
          <div>
            <Link className="service-back" to="/b1pay"><ArrowLeft size={16} />B1Pay</Link>
            <h1>{t('Demo POS')}</h1>
            <p className="b1pay-muted">{t('Merchant terminal. The customer pays with a palm or face and the payment appears in their B1Pay history.')}</p>
          </div>
          <div className="b1pay-head-tools">
            <ModeBadge mode={client?.mode} />
            {client?.mode === 'demo' && <button type="button" className="b1pay-ghost" onClick={resetPayDemo}><RotateCcw size={15} aria-hidden="true" />{t('Reset demo')}</button>}
          </div>
        </header>
        <PosTerminal />
      </div>
    </article>
  )
}
