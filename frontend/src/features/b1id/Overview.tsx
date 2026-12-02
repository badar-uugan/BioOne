import { ArrowRight, BadgeCheck, BarChart3, Hand, LogIn, ScanLine, ShieldCheck, Zap } from 'lucide-react'
import { Link } from 'react-router-dom'
import { registrationLink } from '../account/registration'
import { useB1idSession } from './data/auth'
import { useB1idLanguage as useLanguage } from './i18n'
import './b1id.css'

const benefits = [
  { icon: Zap, title: 'Check in within two seconds', text: 'Show your palm or face at the classroom terminal. No paper list, no card, no queue.' },
  { icon: ShieldCheck, title: 'No buddy check-ins', text: 'A palm or face cannot be lent to a friend, so the roster shows who was really in class.' },
  { icon: BarChart3, title: 'Reports build themselves', text: 'Teachers see present, late and absent live, fix mistakes by hand and export each session.' },
  { icon: Hand, title: 'Palm or face, your choice', text: 'Students pick what is easier. Biometrics are only used with consent and can be deleted.' },
]

export function Overview() {
  const { t } = useLanguage()
  const session = useB1idSession()
  return (
    <section className="service-panel attendance-panel b1id-landing" aria-labelledby="b1id-why">
      <div className="panel-bar"><span><BadgeCheck size={18} aria-hidden="true" /> {t('Why B1ID')}</span><span>{t('Demo')}</span></div>
      <div className="panel-body">
        <h2 id="b1id-why" className="sr-only">{t('Why B1ID')}</h2>
        <ul className="b1id-benefits">
          {benefits.map(({ icon: Icon, title, text }) => (
            <li key={title}><Icon size={20} aria-hidden="true" /><span><strong>{t(title)}</strong><small>{t(text)}</small></span></li>
          ))}
        </ul>
        <div className="b1id-cta">
          {session
            ? <Link className="panel-action" to="/b1id/dashboard">{t('Open my dashboard')} <ArrowRight size={16} /></Link>
            : <>
                <Link className="panel-action" to="/b1id/login"><LogIn size={16} /> {t('Sign in')}</Link>
                <Link className="b1id-outline" to={registrationLink('/b1id')}>{t('Create an account')}</Link>
              </>}
        </div>
        <Link className="b1id-terminal-link" to="/demo-checkin">
          <ScanLine size={18} aria-hidden="true" />
          <span><strong>{t('Classroom terminal (team demo)')}</strong><small>{t('Pick an open class, scan a palm or face and watch the roster update.')}</small></span>
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
      <p className="panel-foot">{t('Fictional classes and students. Sign-in uses email and password; biometrics are only for check-in.')}</p>
    </section>
  )
}
