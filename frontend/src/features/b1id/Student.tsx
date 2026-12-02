import { useState } from 'react'
import { GraduationCap, UserRound } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { useB1idLanguage as useLanguage } from './i18n'
import { coursesFor, findCourse, findStudent, students } from './data/mock'
import { openSessionFor, sessionsFor, statusOf, studentRate, useSessions } from './data/store'
import { CheckIn } from './CheckIn'
import { useFormat } from './format'
import { MethodTag, Schedule, StatusPill } from './ui'

export function Student() {
  const { t } = useLanguage()
  const format = useFormat()
  const sessions = useSessions()
  const [params, setParams] = useSearchParams()
  const student = findStudent(params.get('as')) ?? students[0]
  const myCourses = coursesFor(student.id)
  const [selected, setSelected] = useState<string | null>(null)
  const active = findCourse(selected)

  const history = myCourses
    .flatMap(course => sessionsFor(sessions, course.id).map(session => ({ course, session })))
    .sort((a, b) => b.session.openedAt - a.session.openedAt)
    .slice(0, 8)

  return (
    <div className="b1id-student">
      <div className="b1id-identity">
        <label>
          <span><UserRound size={16} aria-hidden="true" />{t('Viewing as')}</span>
          <select value={student.id} onChange={event => {
            setSelected(null)
            setParams({ as: event.target.value }, { replace: true })
          }}>
            {students.map(item => <option key={item.id} value={item.id}>{item.name} · {item.id}</option>)}
          </select>
        </label>
        <p>{t('Demo identity. Real sign-in and enrolled templates come later.')}</p>
      </div>

      <div className="b1id-grid is-student">
        <section className="service-panel attendance-panel" aria-labelledby="today-title">
          <div className="panel-bar">
            <span><GraduationCap size={18} aria-hidden="true" /> {t('My classes')}</span>
            <span>{student.id}</span>
          </div>
          <div className="panel-body">
            <h2 id="today-title" className="sr-only">{t('My classes')}</h2>
            <ul className="b1id-class-cards">
              {myCourses.map(course => {
                const open = openSessionFor(sessions, course.id)
                const record = open?.records[student.id]
                return (
                  <li key={course.id} className={selected === course.id ? 'is-active' : undefined}>
                    <div>
                      <p className="course-code">{course.code}</p>
                      <strong>{t(course.title)}</strong>
                      <small><Schedule course={course} /></small>
                    </div>
                    {!open ? <span className="roster-note">{t('Check-in not open')}</span>
                      : record ? <span className="b1id-done"><StatusPill status={record.status} /><small>{format.time(record.at)} · <MethodTag method={record.method} /></small></span>
                      : <button type="button" className="b1id-btn" onClick={() => setSelected(course.id)}>{t('Check in')}</button>}
                  </li>
                )
              })}
            </ul>
          </div>
          <p className="panel-foot">{t('Ask your instructor to open check-in, or open it yourself from the instructor view.')}</p>
        </section>

        {active
          ? <CheckIn key={`${active.id}-${student.id}`} course={active} student={student} onClose={() => setSelected(null)} />
          : (
            <section className="b1id-card b1id-empty">
              <h2>{t('Check in for class')}</h2>
              <p>{t('Choose an open class, then confirm it is you with your palm, your face or a demo button.')}</p>
            </section>
          )}
      </div>

      <section className="b1id-card" aria-labelledby="mine-title">
        <h2 id="mine-title">{t('My attendance')}</h2>
        <ul className="b1id-rates">
          {myCourses.map(course => {
            const rate = studentRate(sessions, course.id, student.id)
            return (
              <li key={course.id}>
                <span><span className="course-code">{course.code}</span><strong>{t(course.title)}</strong></span>
                <span className="b1id-rate" aria-hidden="true"><span style={{ width: `${rate?.rate ?? 0}%` }} /></span>
                <span className="b1id-rate-text">{rate ? `${rate.rate}% · ${rate.attended}/${rate.total}` : '—'}</span>
              </li>
            )
          })}
        </ul>
        <ul className="b1id-history is-student">
          {history.map(({ course, session }) => {
            const record = session.records[student.id]
            return (
              <li key={session.id}>
                <span><strong>{format.date(session.openedAt)}</strong><small>{course.code} · {t(course.title)}</small></span>
                <span className="b1id-history-meta">{record && <><MethodTag method={record.method} />{format.time(record.at)}</>}</span>
                <StatusPill status={statusOf(session, student.id)} />
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
