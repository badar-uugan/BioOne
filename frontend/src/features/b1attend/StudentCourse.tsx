import { ArrowLeft, CheckCircle2, Clock, ShieldCheck, XCircle } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { SESSION_KINDS, findCourse, findTeacher, type Session, type SessionKind } from './data/mock'
import { sessionsFor, statusOf, wasHeld } from './data/store'
import { useAttendContext } from './dash/data'
import { buildTerm, dateKey, monthGroups, sessionInWeek, type Term } from './data/term'
import { findUniversity } from '../account/universities'
import { kindLabels, statusLabels, useFormat } from './format'
import { useB1attendLanguage as useLanguage } from './i18n'
import { Schedule } from './ui'

/** /b1attend/dashboard/classes/:id: ONE class, attendance by lecture / lab / seminar as a 16-week table (own records only). Lives inside the dashboard shell. */
export function StudentCourse() {
  const { t } = useLanguage()
  const { courseId } = useParams()
  const { data } = useAttendContext()
  const course = findCourse(courseId)
  const studentId = data.studentId
  // Only a class the student is on, and only of their own university.
  if (!course || !data.courses.some(item => item.id === course.id)) {
    return (
      <div className="pw-stack">
        <Link className="pw-back" to="/b1attend/dashboard/classes"><ArrowLeft size={16} aria-hidden="true" />{t('My classes')}</Link>
        <p className="pw-empty">{data.offline ? t('Cannot reach the BioOne backend.') : t('You are not on this class roster.')}</p>
      </div>
    )
  }
  const mine = sessionsFor(data.sessions, course.id)
  const term = buildTerm(mine.map(item => item.openedAt)) // same weeks as the teacher's picker

  return (
    <div className="pw-stack ba-course-page">
      <Link className="pw-back" to="/b1attend/dashboard/classes"><ArrowLeft size={16} aria-hidden="true" />{t('My classes')}</Link>
      <div className="pw-head">
        <h1>{course.code} {t(course.title)}</h1>
        <p>{findUniversity(course.university)?.short} · {findTeacher(course.teacherId)?.name} · <Schedule course={course} /></p>
      </div>
      {data.offline && <p className="pw-error" role="alert">{t('Cannot reach the BioOne backend.')}</p>}
      <Legend />
      {SESSION_KINDS.map(kind => <WeekTable key={kind} kind={kind} items={mine.filter(item => item.kind === kind)} term={term} studentId={studentId} teacher={findTeacher(course.teacherId)?.name ?? ''} />)}
    </div>
  )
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
  const held = items.filter(item => wasHeld(item))
  const attended = held.filter(item => ['present', 'late'].includes(statusOf(item, studentId))).length

  return (
    <section className="pw-card b1attend-weeks" aria-labelledby={`kind-${kind}`}>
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
