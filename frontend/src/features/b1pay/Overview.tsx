import { ArrowRight, BadgeCheck, CreditCard, Hand, LogIn, ScanLine, ShieldCheck, Zap } from 'lucide-react'
import { Link } from 'react-router-dom'
import { registrationLink } from '../account/registration'
import { useSession } from './data/accounts'
import { useB1payLanguage } from './i18n'
import './b1pay.css'

const benefits = [
  { icon: Zap, title: 'Pay without a card', text: 'No card, phone or cash. Show your palm, then your face, and confirm the amount.' },
  { icon: Hand, title: 'Palm and face', text: 'Your palm finds your account and your face confirms it is you. Both are checked on the server.' },
  { icon: ShieldCheck, title: 'You stay in control', text: 'A match never pays by itself. Palm and face must both pass and you confirm every amount.' },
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
        <Link className="b1pay-pos-link" to="/b1pay/demo-pos"><ScanLine size={18} aria-hidden="true" /><span><strong>{t('Try the demo POS')}</strong><small>{t('Enter an amount, show a palm and a face, and watch the payment land in the customer history.')}</small></span><ArrowRight size={16} aria-hidden="true" /></Link>
      </div>
      <p className="panel-foot">{t('Demo wallet with fictional money. Recognition is real but has no liveness check: not for real payments.')}</p>
    </section>
  )
}
