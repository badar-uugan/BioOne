import { ArrowLeft, RotateCcw } from 'lucide-react'
import { Link } from 'react-router-dom'
import { resetDemo } from '../data/store'
import { useB1idLanguage as useLanguage } from '../i18n'
import { Terminal } from './Terminal'
import '../../../shared/product-pages.css'
// The terminal reuses the B1Pay POS look (.pos-* classes) so both demo devices feel like one product family.
import '../../b1pay/b1pay.css'
import '../b1id.css'

/** /demo-checkin: the classroom door terminal. Team-only demo page, twin of B1Pay /demo-pos. */
export function CheckinPage() {
  const { t } = useLanguage()
  return (
    <article className="service-page b1id-app b1id-term-page" data-product="B1ID">
      <div className="container b1id-shell">
        <header className="b1id-head b1id-term-head">
          <div>
            <Link className="service-back" to="/b1id"><ArrowLeft size={16} />B1ID</Link>
            <h1>{t('Classroom check-in terminal')}</h1>
            <p className="b1id-muted">{t('Mounted by the classroom door. Students scan a palm or face; the teacher sees the roster update live.')}</p>
          </div>
          <button type="button" className="b1id-ghost" onClick={resetDemo}><RotateCcw size={15} aria-hidden="true" />{t('Reset demo')}</button>
        </header>
        <Terminal />
      </div>
    </article>
  )
}
