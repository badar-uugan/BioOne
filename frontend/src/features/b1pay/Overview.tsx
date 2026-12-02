import { ArrowRight, BadgeCheck, CreditCard, Hand, LogIn, ScanLine, ShieldCheck, Zap } from 'lucide-react'
import { Link } from 'react-router-dom'
import { registrationLink } from '../account/registration'
import { useSession } from './data/accounts'
import { useB1payLanguage } from './i18n'
import './b1pay.css'

const benefits = [
  { icon: Zap, title: 'Pay in about two seconds', text: 'No card, phone or cash. Show your palm or face and confirm the amount.' },
  { icon: Hand, title: 'Palm or face, your choice', text: 'Use whichever is easier at the counter. Both work with one account.' },
  { icon: ShieldCheck, title: 'You stay in control', text: 'A match never pays by itself. You confirm every amount, and large payments need your PIN.' },
  { icon: CreditCard, title: 'Every payment in your history', text: 'Sign in to see your balance and every transaction, like online banking.' },
]

export function Overview() {
  const { t } = useB1payLanguage()
  const session = useSession()
  return (
    <section className="service-panel pay-panel b1pay-landing" aria-labelledby="pay-title">
      <div className="panel-bar"><span><BadgeCheck size={18} aria-hidden="true" /> {t('Why B1Pay')}</span><span>{t('Demo')}</span></div>
      <div className="panel-body">
        <h2 id="pay-title" className="sr-only">{t('Why B1Pay')}</h2>
        <ul className="b1pay-benefits">
          {benefits.map(({ icon: Icon, title, text }) => (
            <li key={title}><Icon size={20} aria-hidden="true" /><span><strong>{t(title)}</strong><small>{t(text)}</small></span></li>
          ))}
        </ul>
        <div className="b1pay-cta">
          {session
            ? <Link className="panel-action" to="/b1pay/dashboard">{t('Open my account')} <ArrowRight size={16} /></Link>
            : <>
                <Link className="panel-action" to="/b1pay/login"><LogIn size={16} /> {t('Sign in')}</Link>
                <Link className="b1pay-outline" to={registrationLink('/b1pay')}>{t('Create an account')}</Link>
              </>}
        </div>
        <Link className="b1pay-pos-link" to="/demo-pos"><ScanLine size={18} aria-hidden="true" /><span><strong>{t('Try the demo POS')}</strong><small>{t('Enter an amount, scan a palm and watch the payment land in the customer history.')}</small></span><ArrowRight size={16} aria-hidden="true" /></Link>
      </div>
      <p className="panel-foot">{t('Fictional customers and money. Recognition is simulated.')}</p>
    </section>
  )
}
