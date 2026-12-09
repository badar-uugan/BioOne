import { ArrowLeft, CheckCircle2, Clock, ShieldCheck, XCircle } from 'lucide-react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { useB1attendSession } from './data/auth'
import { SESSION_KINDS, findCourse, findTeacher, type Session, type SessionKind } from './data/mock'
import { coursesOfStudent, sessionsFor, statusOf, useBackendError, useExcuses, useMyAttendance, useSessions } from './data/store'
import { useB1attendTheme } from './data/theme'
import { buildTerm, dateKey, monthGroups, sessionInWeek, type Term } from './data/term'
import { findUniversity } from '../account/universities'
import { kindLabels, statusLabels, useFormat } from './format'
import { useB1attendLanguage as useLanguage } from './i18n'
import { Schedule } from './ui'
import { ThemeToggle } from './ThemeToggle'
import { ProductName } from '../../shared/ProductName'
import '../../shared/product-pages.css'
import './b1attend.css'

/** /b1attend/course/:id: ONE class, attendance by lecture / lab / seminar as a 16-week table (own records only). */
export function StudentCourse() {
  const { t } = useLanguage()
  const { courseId } = useParams()
  const session = useB1attendSession()
  const theme = useB1attendTheme()
  const sessions = useSessions()
  useExcuses()
  useMyAttendance(session && session.role === 'student' ? { name: session.name, enrolled: session.enrolled } : null)
  const offline = useBackendError()
  const course = findCourse(courseId)
  if (!session || session.role !== 'student') return <Navigate to="/b1attend/login" replace />
  const studentId = session.studentId ?? ''
  const shell = (children: React.ReactNode) => (
    <article className="service-page b1attend-app" data-product="B1Attend" data-theme={theme}>
      <div className="container b1attend-shell">{children}</div>
    </article>
  )
  // Only a class the student is on, and only of their own university.
  if (!course || !coursesOfStudent(studentId).some(item => item.id === course.id)) {
    return shell(<>
      <div className="b1attend-auth-top"><Link className="service-back" to="/b1attend/dashboard"><ArrowLeft size={16} />{t('My classes')}</Link><ThemeToggle /></div>
      <p className="roster-note">{offline ? t('Cannot reach the BioOne backend.') : t('You are not on this class roster.')}</p>
    </>)
  }
  const mine = sessionsFor(sessions, course.id)
  const term = buildTerm(mine.map(item => item.openedAt)) // same weeks as the teacher's picker

  return shell(<>
    <header className="b1attend-head">
      <div className="b1attend-auth-top">
        <Link className="service-back" to="/b1attend/dashboard"><ArrowLeft size={16} /><ProductName name="B1Attend" /> · {t('My classes')}</Link>
        <ThemeToggle />
      </div>
      <h1 className="b1attend-course-title">{course.code} {t(course.title)}</h1>
      <p className="b1attend-muted">
        {findUniversity(course.university)?.short} · {findTeacher(course.teacherId)?.name} · <Schedule course={course} />
      </p>
    </header>
    {offline && <p className="b1attend-error" role="alert">{t('Cannot reach the BioOne backend.')}</p>}
    <Legend />
    {SESSION_KINDS.map(kind => <WeekTable key={kind} kind={kind} items={mine.filter(item => item.kind === kind)} term={term} studentId={studentId} teacher={findTeacher(course.teacherId)?.name ?? ''} />)}
  </>)
}

const icons = { present: CheckCircle2, late: Clock, absent: XCircle, excused: ShieldCheck } as const

function Legend() {
  const { t } = useLanguage()
  return (
    <ul className="b1attend-legend-row" aria-label={t('Legend')}>
      {(['present', 'late', 'absent', 'excused'] as const).map(key => {
        const Icon = icons[key]
        return <li key={key} className={`is-${key}`}><Icon size={15} aria-hidden="true" />{t(statusLabels[key])}</li>
      })}
    </ul>
  )
}

/** One kind (lecture / lab / seminar): months over weeks over one status icon per week. Future weeks stay empty. */
function WeekTable({ kind, items, term, studentId, teacher }: { kind: SessionKind; items: Session[]; term: Term; studentId: string; teacher: string }) {
  const { t, language } = useLanguage()
  const format = useFormat()
  const months = monthGroups(term, language)
  const held = items.filter(item => item.closedAt)
  const attended = held.filter(item => ['present', 'late'].includes(statusOf(item, studentId))).length

  return (
    <section className="b1attend-card b1attend-weeks" aria-labelledby={`kind-${kind}`}>
      <div className="b1attend-card-head">
        <h2 id={`kind-${kind}`}>{t(kindLabels[kind])} <span className="b1attend-muted b1attend-weeks-teacher">{teacher}</span></h2>
        <span className="b1attend-muted">{attended}/{held.length}</span>
      </div>
      <div className="b1attend-weeks-scroll">
        <table className="b1attend-weeks-table">
          <thead>
            <tr>{months.map(month => <th key={month.key} colSpan={month.span} scope="colgroup">{month.label}</th>)}</tr>
            <tr>{term.weeks.map((week, index) => <th key={index} scope="col" className="b1attend-week-day">{week.getDate()}</th>)}</tr>
          </thead>
          <tbody>
            <tr>
              {term.weeks.map((week, index) => {
                // Any week with a session shows its status, in the term or not, past or future. Weeks without one stay empty.
                const item = sessionInWeek(items, kind, dateKey(week))
                if (!item) return <td key={index} className="is-empty" aria-label={`${week.getMonth() + 1}/${week.getDate()}`} />
                const status = statusOf(item, studentId)
                const record = item.records[studentId]
                const label = t(statusLabels[status])
                const detail = `${format.date(item.openedAt)} ${format.time(item.openedAt)} · ${label}${record ? ` · ${t(record.method === 'manual' ? 'Manual' : record.method === 'palm' ? 'Palm' : 'Face')} ${format.time(record.at)}` : ''}${record?.edited ? ` · ${t('edited')}` : ''}`
                if (status === 'waiting') return <td key={index} className="is-waiting" title={detail} aria-label={detail}><span className="b1attend-week-dot" /></td>
                const Icon = icons[status]
                return <td key={index} className={`is-${status}`} title={detail} aria-label={detail}><Icon size={18} aria-hidden="true" /></td>
              })}
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  )
}
