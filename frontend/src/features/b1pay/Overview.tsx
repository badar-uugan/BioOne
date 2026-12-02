import { ArrowRight, ScanLine, Wallet } from 'lucide-react'
import { Link } from 'react-router-dom'
import { usePayClient } from './data/client'
import { useB1payLanguage } from './i18n'
import { ModeBadge } from './ModeBadge'
import './b1pay.css'

const entries = [
  { to: '/b1pay/pos', icon: ScanLine, title: 'Checkout terminal', text: 'Enter an amount, scan a palm or face and confirm the payment.' },
  { to: '/b1pay/wallet', icon: Wallet, title: 'My wallet', text: 'See the balance, payment history, top up and set a PIN.' },
]

export function Overview() {
  const { t } = useB1payLanguage()
  const client = usePayClient()
  return (
    <section className="service-panel pay-panel" aria-labelledby="pay-title">
      <div className="panel-bar"><span><Wallet size={18} aria-hidden="true" /> B1Pay</span><ModeBadge mode={client?.mode} /></div>
      <div className="panel-body">
        <h2 id="pay-title">{t('Try both sides of a biometric checkout.')}</h2>
        <ul className="b1pay-entries">
          {entries.map(({ to, icon: Icon, title, text }) => (
            <li key={to}>
              <Link to={to}>
                <Icon size={22} aria-hidden="true" />
                <span><strong>{t(title)}</strong><small>{t(text)}</small></span>
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <p className="panel-foot">{t('Fictional customers and money. Recognition is simulated.')}</p>
    </section>
  )
}
