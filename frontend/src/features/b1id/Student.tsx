import { CalendarDays, CheckCircle2, CircleAlert, Fingerprint, GraduationCap, Hand, History, ScanFace, ScanLine } from 'lucide-react'
import { Link } from 'react-router-dom'
import { registrationLink } from '../account/registration'
import type { B1idSession } from './data/auth'
import { findTeacher, isToday } from './data/mock'
import { coursesOfStudent, findStudent, openSessionFor, sessionsFor, statusOf, studentRate, useExcuses, useLinked, useSessions } from './data/store'
import { useFormat } from './format'
import { useB1idLanguage as useLanguage } from './i18n'
import { MethodTag, Schedule, StatusPill } from './ui'
import { StudentExcuse } from './StudentExcuse'
import { findUniversity } from '../account/universities'

/** Student dashboard: information only. Check-in happens at the classroom terminal, not on the phone. */
export function Student({ session }: { session: B1idSession }) {
  const { t } = useLanguage()
  const format = useFormat()
  const sessions = useSessions()
  const linked = useLinked()
  useExcuses() // approved excuses change statuses
  const studentId = session.studentId ?? ''
  const student = findStudent(studentId, linked)
  const joinedAt = linked.find(item => item.id === studentId)?.joinedAt ?? 0 // GUESS: teacher-added classes count from the start for the student view
  const myCourses = coursesOfStudent(studentId, linked)

  const history = myCourses
    .flatMap(course => sessionsFor(sessions, course.id).filter(item => (item.closedAt ?? Infinity) >= joinedAt).map(item => ({ course, item })))
    .sort((a, b) => b.item.openedAt - a.item.openedAt)
    .slice(0, 10)

  const enrolled = session.enrolled
  const canCheckIn = session.b1idActive && enrolled.length > 0
  const bothEnrolled = enrolled.includes('palm') && enrolled.includes('face')

  return (
    <div className="b1id-student">
      <div className="b1id-grid is-student">
        <section className="service-panel attendance-panel" aria-labelledby="today-title">
          <div className="panel-bar">
            <span><GraduationCap size={18} aria-hidden="true" /> {t('My classes')}</span>
            <span>{findUniversity(student?.university ?? 'num')?.short} · {studentId}</span>
          </div>
          <div className="panel-body">
            <h2 id="today-title" className="sr-only">{t('My classes')}</h2>
            {!myCourses.length && <p className="roster-note">{t('You are not on any class roster yet.')}</p>}
            <ul className="b1id-class-cards">
              {myCourses.map(course => {
                const open = openSessionFor(sessions, course.id)
                const record = open?.records[studentId]
                return (
                  <li key={course.id} className={open ? 'is-active' : undefined}>
                    <div>
                      <p className="course-code">{course.code}{isToday(course) && <em className="b1id-today">{t('Today')}</em>}</p>
                      <strong>{t(course.title)}</strong>
                      <small><Schedule course={course} /> · {findTeacher(course.teacherId)?.name}</small>
                    </div>
                    {!open ? <span className="roster-note">{t('Check-in not open')}</span>
                      : record ? <span className="b1id-done"><StatusPill status={record.status} /><small>{format.time(record.at)} · <MethodTag method={record.method} /></small></span>
                      : <span className="b1id-live"><ScanLine size={14} aria-hidden="true" /> {t('Open now: scan at the classroom terminal')}</span>}
                  </li>
                )
              })}
            </ul>
          </div>
          <p className="panel-foot">{t('Check in with your palm or face at the terminal by the classroom door.')}</p>
        </section>

        <section className="b1id-card b1id-bio" aria-labelledby="bio-title">
          <h2 id="bio-title"><Fingerprint size={18} aria-hidden="true" />{t('Biometrics and consent')}</h2>
          <ul className="b1id-bio-list">
            <li><Hand size={18} aria-hidden="true" /><span>{t('Palm')}</span>{enrolled.includes('palm') ? <Ok text={t('Enrolled')} /> : <Missing text={t('Not enrolled')} />}</li>
            <li><ScanFace size={18} aria-hidden="true" /><span>{t('Face')}</span>{enrolled.includes('face') ? <Ok text={t('Enrolled')} /> : <Missing text={t('Not enrolled')} />}</li>
            <li><CheckCircle2 size={18} aria-hidden="true" /><span>{t('B1ID consent')}</span>{session.b1idActive ? <Ok text={t('Granted')} /> : <Missing text={t('Not given')} />}</li>
          </ul>
          <p className="b1id-muted">
            {canCheckIn
              ? t('You can check in at the classroom terminal. Only a template is stored, never your photo.')
              : t('Enroll a palm or face and give B1ID consent before you can check in at the terminal.')}
          </p>
          {session.mode === 'api'
            ? bothEnrolled
              ? <Link className="b1id-btn is-outline is-small" to="/register?enroll=b1id">{t('Register again')}</Link>
              : <Link className="b1id-btn" to="/register?enroll=b1id">{t('Register palm and face')}</Link>
            : !canCheckIn && <Link className="b1id-btn" to={registrationLink('/b1id')}>{t('Enroll in BioOne')}</Link>}
          {session.mode === 'demo' && <p className="b1id-muted b1id-small">{t('Demo account: enrollment status is fictional.')}</p>}
        </section>
      </div>

      {myCourses.length > 0 && <StudentExcuse studentId={studentId} courses={myCourses} />}

      <section className="b1id-card" aria-labelledby="mine-title">
        <h2 id="mine-title"><CalendarDays size={18} aria-hidden="true" />{t('My attendance')}</h2>
        <ul className="b1id-rates">
          {myCourses.map(course => {
            const rate = studentRate(sessions, course.id, studentId, joinedAt)
            return (
              <li key={course.id} className={rate && rate.rate < 70 ? 'is-low' : undefined}>
                <span><span className="course-code">{course.code}</span><strong>{t(course.title)}</strong></span>
                <span className="b1id-rate" aria-hidden="true"><span style={{ width: `${rate?.rate ?? 0}%` }} /></span>
                <span className="b1id-rate-text">{rate ? `${rate.rate}% · ${rate.attended}/${rate.total}` : '—'}</span>
              </li>
            )
          })}
        </ul>
        <h3 className="b1id-subhead"><History size={16} aria-hidden="true" />{t('Recent sessions')}</h3>
        {history.length ? (
          <ul className="b1id-history is-student">
            {history.map(({ course, item }) => {
              const record = item.records[studentId]
              return (
                <li key={item.id}>
                  <span><strong>{format.date(item.openedAt)}</strong><small>{course.code} · {t(course.title)}</small></span>
                  <span className="b1id-history-meta">{record && <><MethodTag method={record.method} />{format.time(record.at)}{record.edited && <em> · {t('edited')}</em>}</>}</span>
                  <StatusPill status={statusOf(item, studentId)} />
                </li>
              )
            })}
          </ul>
        ) : <p className="roster-note">{t('No sessions yet.')}</p>}
      </section>
    </div>
  )
}

const Ok = ({ text }: { text: string }) => <em className="b1id-ok"><CheckCircle2 size={15} aria-hidden="true" />{text}</em>
const Missing = ({ text }: { text: string }) => <em className="b1id-missing"><CircleAlert size={15} aria-hidden="true" />{text}</em>
