import { CalendarDays, CheckCircle2, CircleAlert, Fingerprint, GraduationCap, Hand, History, ScanFace, ScanLine } from 'lucide-react'
import { Link } from 'react-router-dom'
import { registrationLink } from '../account/registration'
import type { B1attendSession } from './data/auth'
import { findTeacher, isToday } from './data/mock'
import { coursesOfStudent, findStudent, joinedAt, openSessionFor, sessionsFor, statusOf, studentRate, useBackendError, useExcuses, useMyAttendance, useSessions } from './data/store'
import { useFormat } from './format'
import { useB1attendLanguage as useLanguage } from './i18n'
import { MethodTag, Schedule, StatusPill } from './ui'
import { StudentExcuse } from './StudentExcuse'
import { StudentRequests } from './StudentRequests'
import { findUniversity } from '../account/universities'

/** Student dashboard: information only. Check-in happens at the classroom terminal, not on the phone. */
export function Student({ session }: { session: B1attendSession }) {
  const { t } = useLanguage()
  const format = useFormat()
  const sessions = useSessions()
  useExcuses() // approved excuses change statuses
  useMyAttendance({ name: session.name, enrolled: session.enrolled }) // own classes and own records, from the server
  const offline = useBackendError()
  const studentId = session.studentId ?? ''
  const student = findStudent(studentId)
  const myCourses = coursesOfStudent(studentId)

  const history = myCourses
    .flatMap(course => sessionsFor(sessions, course.id).filter(item => (item.closedAt ?? Infinity) >= joinedAt(course.id, studentId)).map(item => ({ course, item })))
    .sort((a, b) => b.item.openedAt - a.item.openedAt)
    .slice(0, 10)

  const enrolled = session.enrolled
  const canCheckIn = session.b1attendActive && enrolled.length > 0
  const bothEnrolled = enrolled.includes('palm') && enrolled.includes('face')

  return (
    <div className="b1attend-student">
      <div className="b1attend-grid is-student">
        <section className="service-panel attendance-panel" aria-labelledby="today-title">
          <div className="panel-bar">
            <span><GraduationCap size={18} aria-hidden="true" /> {t('My classes')}</span>
            <span>{findUniversity(student?.university ?? 'num')?.short} · {studentId}</span>
          </div>
          <div className="panel-body">
            <h2 id="today-title" className="sr-only">{t('My classes')}</h2>
            {offline && <p className="b1attend-error" role="alert">{t('Cannot reach the BioOne backend.')}</p>}
            {!myCourses.length && <p className="roster-note">{t('You are not on any class roster yet.')}</p>}
            <ul className="b1attend-class-cards">
              {myCourses.map(course => {
                const open = openSessionFor(sessions, course.id)
                const record = open?.records[studentId]
                return (
                  <li key={course.id} className={open ? 'is-active' : undefined}>
                    <div>
                      <p className="course-code">{course.code}{isToday(course) && <em className="b1attend-today">{t('Today')}</em>}</p>
                      <strong>{t(course.title)}</strong>
                      <small><Schedule course={course} /> · {findTeacher(course.teacherId)?.name}</small>
                    </div>
                    {!open ? <span className="roster-note">{t('Check-in not open')}</span>
                      : record ? <span className="b1attend-done"><StatusPill status={record.status} /><small>{format.time(record.at)} · <MethodTag method={record.method} /></small></span>
                      : <span className="b1attend-live"><ScanLine size={14} aria-hidden="true" /> {t('Open now: scan at the classroom terminal')}</span>}
                  </li>
                )
              })}
            </ul>
          </div>
          <p className="panel-foot">{t('Check in with your palm or face at the terminal by the classroom door.')}</p>
        </section>

        <section className="b1attend-card b1attend-bio" aria-labelledby="bio-title">
          <h2 id="bio-title"><Fingerprint size={18} aria-hidden="true" />{t('Biometrics and consent')}</h2>
          <ul className="b1attend-bio-list">
            <li><Hand size={18} aria-hidden="true" /><span>{t('Palm')}</span>{enrolled.includes('palm') ? <Ok text={t('Enrolled')} /> : <Missing text={t('Not enrolled')} />}</li>
            <li><ScanFace size={18} aria-hidden="true" /><span>{t('Face')}</span>{enrolled.includes('face') ? <Ok text={t('Enrolled')} /> : <Missing text={t('Not enrolled')} />}</li>
            <li><CheckCircle2 size={18} aria-hidden="true" /><span>{t('B1Attend consent')}</span>{session.b1attendActive ? <Ok text={t('Granted')} /> : <Missing text={t('Not given')} />}</li>
          </ul>
          <p className="b1attend-muted">
            {canCheckIn
              ? t('You can check in at the classroom terminal. Only a template is stored, never your photo.')
              : t('Enroll a palm or face and give B1Attend consent before you can check in at the terminal.')}
          </p>
          {session.mode === 'api'
            ? bothEnrolled
              ? <Link className="b1attend-btn is-outline is-small" to="/register?enroll=b1attend">{t('Register again')}</Link>
              : <Link className="b1attend-btn" to="/register?enroll=b1attend">{t('Register palm and face')}</Link>
            : !canCheckIn && <Link className="b1attend-btn" to={registrationLink('/b1attend')}>{t('Enroll in BioOne')}</Link>}
          {session.mode === 'demo' && <p className="b1attend-muted b1attend-small">{t('Demo account: enrollment status is fictional.')}</p>}
        </section>
      </div>

      {session.mode === 'api' && <StudentRequests studentId={studentId} />}

      {myCourses.length > 0 && <StudentExcuse studentId={studentId} courses={myCourses} />}

      <section className="b1attend-card" aria-labelledby="mine-title">
        <h2 id="mine-title"><CalendarDays size={18} aria-hidden="true" />{t('My attendance')}</h2>
        <ul className="b1attend-rates">
          {myCourses.map(course => {
            const rate = studentRate(sessions, course.id, studentId, joinedAt(course.id, studentId))
            return (
              <li key={course.id} className={rate && rate.rate < 70 ? 'is-low' : undefined}>
                <span><span className="course-code">{course.code}</span><strong>{t(course.title)}</strong></span>
                <span className="b1attend-rate" aria-hidden="true"><span style={{ width: `${rate?.rate ?? 0}%` }} /></span>
                <span className="b1attend-rate-text">{rate ? `${rate.rate}% · ${rate.attended}/${rate.total}` : '—'}</span>
              </li>
            )
          })}
        </ul>
        <h3 className="b1attend-subhead"><History size={16} aria-hidden="true" />{t('Recent sessions')}</h3>
        {history.length ? (
          <ul className="b1attend-history is-student">
            {history.map(({ course, item }) => {
              const record = item.records[studentId]
              return (
                <li key={item.id}>
                  <span><strong>{format.date(item.openedAt)}</strong><small>{course.code} · {t(course.title)} · {findTeacher(course.teacherId)?.name}</small></span>
                  <span className="b1attend-history-meta">{record && <><MethodTag method={record.method} />{format.time(record.at)}{record.edited && <em> · {t('edited')}</em>}</>}</span>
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

const Ok = ({ text }: { text: string }) => <em className="b1attend-ok"><CheckCircle2 size={15} aria-hidden="true" />{text}</em>
const Missing = ({ text }: { text: string }) => <em className="b1attend-missing"><CircleAlert size={15} aria-hidden="true" />{text}</em>
