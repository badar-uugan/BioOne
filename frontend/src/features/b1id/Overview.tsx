import { ArrowRight, BookOpen, ClipboardList, GraduationCap } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useB1idLanguage as useLanguage } from './i18n'
import { courses } from './data/mock'
import { openSessionFor, useSessions } from './data/store'
import './b1id.css'

const entries = [
  { to: '/b1id/teacher', icon: ClipboardList, title: 'Instructor view', text: 'Open check-in, review the roster and correct attendance by hand.' },
  { to: '/b1id/student', icon: GraduationCap, title: 'Student view', text: 'Check in with your palm, face or a demo button and see your attendance.' },
]

export function Overview() {
  const { t } = useLanguage()
  const sessions = useSessions()
  const live = courses.filter(course => openSessionFor(sessions, course.id))
  return (
    <section className="service-panel attendance-panel" aria-labelledby="class-title">
      <div className="panel-bar"><span><BookOpen size={18} aria-hidden="true" /> B1ID</span><span>{t('Demo classroom')}</span></div>
      <div className="panel-body">
        <h2 id="class-title">{t('Try both sides of class attendance.')}</h2>
        <div className="session-status" aria-live="polite">
          <span>{t(live.length ? 'Check-in open' : 'Ready for class')}</span>
          <strong>{live.length ? live.map(course => course.code).join(', ') : `${courses.length} ${t('demo classes')}`}</strong>
        </div>
        <ul className="b1id-entries">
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
      <p className="panel-foot">{t('Fictional classes and students. The camera stays on your device.')}</p>
    </section>
  )
}
