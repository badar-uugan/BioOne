import { useState } from 'react'
import { CalendarDays, CheckCircle2, CircleAlert, Fingerprint, GraduationCap, Hand, LogOut, ScanFace, ScanLine } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { B1idSession } from './data/auth'
import { b1id, useResource } from './data/api'
import { statusOf } from './data/types'
import { useFormat } from './format'
import { useB1idLanguage as useLanguage } from './i18n'
import { MethodTag, Schedule, StatusPill } from './ui'

const joinError: Record<string, string> = { course_not_found: 'No class has this code.', network: 'Cannot reach the BioOne backend.' }

/** Student dashboard: join classes with a code, see today's check-in state and your own attendance. Check-in itself happens at the teacher's camera. */
export function Student({ session }: { session: B1idSession }) {
  const { t } = useLanguage()
  const format = useFormat()
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const list = useResource(() => b1id.courses(), 'courses', 4000)
  const courses = list.data ?? []
  const enrolled = session.enrolled
  const canCheckIn = session.b1idActive && enrolled.length > 0
  const bothEnrolled = enrolled.includes('palm') && enrolled.includes('face')

  return (
    <div className="b1id-student">
      <div className="b1id-grid is-student">
        <section className="service-panel attendance-panel" aria-labelledby="today-title">
          <div className="panel-bar"><span><GraduationCap size={18} aria-hidden="true" /> {t('My classes')}</span><span>{session.studentId ?? ''}</span></div>
          <div className="panel-body">
            <h2 id="today-title" className="sr-only">{t('My classes')}</h2>
            <form className="b1id-join" onSubmit={async event => {
              event.preventDefault()
              setBusy(true); setError('')
              const result = await b1id.join(code)
              setBusy(false)
              if (result.ok) { setCode(''); await list.reload() } else setError(result.code)
            }}>
              <label className="b1id-field">{t('Join a class with its code')}
                <input value={code} onChange={event => { setCode(event.target.value.toUpperCase()); setError('') }} maxLength={12} minLength={4} required autoCapitalize="characters" placeholder="ABC123" />
              </label>
              <button className="b1id-btn" disabled={busy}>{t('Join class')}</button>
              {error && <p className="b1id-error" role="alert">{t(joinError[error] ?? joinError.network)}</p>}
            </form>
            {!list.loading && !courses.length && <p className="roster-note">{t('You are not on any class roster yet. Ask your teacher for the join code.')}</p>}
            <ul className="b1id-class-cards">
              {courses.map(course => (
                <li key={course.id} className={course.openSession ? 'is-active' : undefined}>
                  <div>
                    <p className="course-code">{course.code}</p>
                    <strong>{course.title}</strong>
                    <small><Schedule course={course} />{course.teacher ? ` · ${course.teacher}` : ''}</small>
                  </div>
                  {course.openSession
                    ? <span className="b1id-live"><ScanLine size={14} aria-hidden="true" /> {t('Open now: show your palm or face to the teacher’s camera')}</span>
                    : <span className="roster-note">{t('Check-in not open')}</span>}
                  <button type="button" className="b1id-ghost is-danger" onClick={() => { if (window.confirm(t('Leave this class?'))) void b1id.leave(course.id).then(() => list.reload()) }}>
                    <LogOut size={14} aria-hidden="true" />{t('Leave')}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <p className="panel-foot">{t('Check in with your palm or face at your teacher’s camera during class.')}</p>
        </section>

        <section className="b1id-card b1id-bio" aria-labelledby="bio-title">
          <h2 id="bio-title"><Fingerprint size={18} aria-hidden="true" />{t('Biometrics and consent')}</h2>
          <ul className="b1id-bio-list">
            <li><Hand size={18} aria-hidden="true" /><span>{t('Palm')}</span>{enrolled.includes('palm') ? <Ok text={t('Enrolled')} /> : <Missing text={t('Not enrolled')} />}</li>
            <li><ScanFace size={18} aria-hidden="true" /><span>{t('Face')}</span>{enrolled.includes('face') ? <Ok text={t('Enrolled')} /> : <Missing text={t('Not enrolled')} />}</li>
            <li><CheckCircle2 size={18} aria-hidden="true" /><span>{t('B1ID consent')}</span>{session.b1idActive ? <Ok text={t('Granted')} /> : <Missing text={t('Not given')} />}</li>
          </ul>
          <p className="b1id-muted">
            {canCheckIn ? t('You can check in at your teacher’s camera. Only a template is stored, never your photo.') : t('Enroll a palm or face and give B1ID consent before you can check in.')}
          </p>
          {bothEnrolled
            ? <Link className="b1id-btn is-outline is-small" to="/register?enroll=b1id">{t('Register again')}</Link>
            : <Link className="b1id-btn" to="/register?enroll=b1id">{t('Register palm and face')}</Link>}
        </section>
      </div>

      {courses.map(course => <MyAttendance key={course.id} courseId={course.id} title={`${course.code} · ${course.title}`} userId={session.userId} format={format} />)}
    </div>
  )
}

function MyAttendance({ courseId, title, userId, format }: { courseId: string; title: string; userId: string; format: ReturnType<typeof useFormat> }) {
  const { t } = useLanguage()
  const detail = useResource(() => b1id.course(courseId), courseId, 4000)
  const sessions = detail.data?.sessions ?? []
  const closed = sessions.filter(item => item.closedAt)
  const attended = closed.filter(item => ['present', 'late'].includes(statusOf(item, userId))).length
  return (
    <section className="b1id-card" aria-label={title}>
      <h2><CalendarDays size={18} aria-hidden="true" />{title}</h2>
      <p className="b1id-muted">{closed.length ? `${t('Attended')}: ${attended}/${closed.length}` : t('No closed sessions yet.')}</p>
      {sessions.length > 0 && (
        <ul className="b1id-history is-student">
          {sessions.map(item => {
            const record = item.records[userId]
            return (
              <li key={item.id}>
                <span><strong>{format.date(item.openedAt)}</strong><small>{format.time(item.openedAt)}</small></span>
                <span className="b1id-history-meta">{record && <><MethodTag method={record.method} />{format.time(record.at)}{record.edited && <em> · {t('edited')}</em>}</>}</span>
                <StatusPill status={statusOf(item, userId)} />
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

const Ok = ({ text }: { text: string }) => <em className="b1id-ok"><CheckCircle2 size={15} aria-hidden="true" />{text}</em>
const Missing = ({ text }: { text: string }) => <em className="b1id-missing"><CircleAlert size={15} aria-hidden="true" />{text}</em>
