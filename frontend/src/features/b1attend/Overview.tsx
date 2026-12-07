import { ArrowRight, BadgeCheck, BarChart3, ChevronDown, Hand, LogIn, ScanLine, ShieldCheck, Zap } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { registrationLink } from '../account/registration'
import { startTeacherDemo, useB1attendSession } from './data/auth'
import { useB1attendLanguage as useLanguage } from './i18n'
import { coursesOfTeacher, teachers } from './data/mock'
import { universities } from '../account/universities'
import './b1attend.css'

const benefits = [
  { icon: Zap, title: 'Check in within two seconds', text: 'Show your palm or face at the classroom terminal. No paper list, no card, no queue.' },
  { icon: ShieldCheck, title: 'No buddy check-ins', text: 'A palm or face cannot be lent to a friend, so the roster shows who was really in class.' },
  { icon: BarChart3, title: 'Reports build themselves', text: 'Teachers see present, late and absent live, fix mistakes by hand and export each session.' },
  { icon: Hand, title: 'Palm or face, your choice', text: 'Students pick what is easier. Biometrics are only used with consent and can be deleted.' },
]

export function Overview() {
  const { t } = useLanguage()
  const session = useB1attendSession()
  const navigate = useNavigate()
  const [demoOpen, setDemoOpen] = useState(false)
  return (
    <section className="service-panel pay-panel b1attend-term-panel b1attend-landing" aria-labelledby="b1attend-why">
      <div className="panel-bar"><span><BadgeCheck size={18} aria-hidden="true" /> {t('Why B1Attend')}</span><span>{t('Demo')}</span></div>
      <div className="panel-body">
        <h2 id="b1attend-why" className="sr-only">{t('Why B1Attend')}</h2>
        <ul className="b1attend-benefits">
          {benefits.map(({ icon: Icon, title, text }) => (
            <li key={title}><Icon size={20} aria-hidden="true" /><span><strong>{t(title)}</strong><small>{t(text)}</small></span></li>
          ))}
        </ul>
        <div className="b1attend-cta">
          {session?.role === 'student'
            ? <Link className="panel-action" to="/b1attend/dashboard">{t('Open my dashboard')} <ArrowRight size={16} /></Link>
            : <>
                <Link className="panel-action" to="/b1attend/login"><LogIn size={16} /> {t('Sign in')}</Link>
                <Link className="b1attend-outline" to={registrationLink('/b1attend')}>{t('Create an account')}</Link>
              </>}
        </div>
        <button type="button" className="b1attend-terminal-link" aria-expanded={demoOpen} onClick={() => setDemoOpen(open => !open)}>
          <ScanLine size={18} aria-hidden="true" />
          <span><strong>{t('Teacher demo dashboard')}</strong><small>{t('Pick a teacher and a class, add students by their BioOne student ID, then open attendance: the camera finds them by palm or face.')}</small></span>
          <ChevronDown size={16} aria-hidden="true" />
        </button>
        {demoOpen && (
          <div className="b1attend-demo-groups">
            {universities.map(uni => (
              <div key={uni.id}>
                <p className="b1attend-label">{uni.short}</p>
                <ul className="b1attend-demo-teachers">
                  {teachers.filter(item => item.university === uni.id).map(teacher => {
                    const classes = coursesOfTeacher(teacher.id)
                    return (
                      <li key={teacher.id}>
                        <button type="button" onClick={() => { startTeacherDemo(teacher.id); navigate('/b1attend/dashboard') }}>
                          <strong>{teacher.name}</strong>
                          <small>{classes.map(item => t(item.title)).join(' · ')}</small>
                          <ArrowRight size={15} aria-hidden="true" />
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
      <p className="panel-foot">{t('Demo accounts, fictional classes. Recognition searches only people registered for B1Attend.')}</p>
    </section>
  )
}
