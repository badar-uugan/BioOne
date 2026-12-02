import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ClipboardList, History, Lock, LockOpen, Search } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { useB1idLanguage as useLanguage } from './i18n'
import { LATE_AFTER_MINUTES, courses, findCourse, findStudent, type DisplayStatus, type Status } from './data/mock'
import { closeSession, openSession, openSessionFor, sessionsFor, setStatus, statusOf, summarize, useSessions } from './data/store'
import { statusLabels, useFormat } from './format'
import { Avatar, MethodTag, Schedule, StatusPill } from './ui'

const filters: (DisplayStatus | 'all')[] = ['all', 'waiting', 'present', 'late', 'absent', 'excused']
const editable: Status[] = ['present', 'late', 'absent', 'excused']

export function Teacher() {
  const { t } = useLanguage()
  const format = useFormat()
  const sessions = useSessions()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<DisplayStatus | 'all'>('all')

  const course = findCourse(params.get('course')) ?? courses[0]
  const history = useMemo(() => sessionsFor(sessions, course.id), [sessions, course.id])
  const open = openSessionFor(sessions, course.id)
  const session = history.find(item => item.id === params.get('session')) ?? open ?? history[0]
  const viewingPast = Boolean(session && session !== open && params.get('session'))
  const { counts, attended, total } = summarize(session, course)

  const roster = course.studentIds
    .map(id => findStudent(id)!)
    .filter(student => filter === 'all' || statusOf(session, student.id) === filter)
    .filter(student => `${student.name} ${student.id}`.toLowerCase().includes(query.trim().toLowerCase()))

  const go = (next: Record<string, string | null>) => {
    const merged = new URLSearchParams(params)
    Object.entries(next).forEach(([key, value]) => (value ? merged.set(key, value) : merged.delete(key)))
    setParams(merged, { replace: true })
  }

  const statusText = open && session === open
    ? `${t('Check-in open')} · ${format.time(open.openedAt)}`
    : session
      ? `${t('Session closed')} · ${format.date(session.openedAt)}`
      : t('Ready for class')

  return (
    <div className="b1id-grid">
      <aside className="b1id-side" aria-labelledby="my-classes">
        <p className="b1id-label" id="my-classes">{t('My classes')}</p>
        <ul className="b1id-course-list">
          {courses.map(item => {
            const live = openSessionFor(sessions, item.id)
            return (
              <li key={item.id}>
                <Link
                  to={`?course=${item.id}`}
                  replace
                  className={`b1id-course${item.id === course.id ? ' is-active' : ''}`}
                  aria-current={item.id === course.id ? 'page' : undefined}
                >
                  <span className="course-code">{item.code}</span>
                  <strong>{t(item.title)}</strong>
                  <small><Schedule course={item} /></small>
                  {live && <span className="b1id-live">{t('Check-in open')}</span>}
                </Link>
              </li>
            )
          })}
        </ul>
      </aside>

      <div className="b1id-main">
        <section className="service-panel attendance-panel" aria-labelledby="session-title">
          <div className="panel-bar">
            <span><ClipboardList size={18} aria-hidden="true" /> {course.code}</span>
            <span>{t('Demo instructor')}</span>
          </div>
          <div className="panel-body">
            <div className="class-header">
              <div>
                <p className="course-code">{t(course.room)} · {course.studentIds.length} {t('students')}</p>
                <h2 id="session-title">{t(course.title)}</h2>
              </div>
              {open && session === open
                ? <button type="button" className="b1id-btn is-outline" onClick={() => closeSession(open.id)}><Lock size={16} aria-hidden="true" />{t('Close check-in')}</button>
                : <button type="button" className="b1id-btn" onClick={() => go({ session: openSession(course.id).id })}><LockOpen size={16} aria-hidden="true" />{t(open ? 'Back to open session' : 'Open check-in')}</button>}
            </div>

            <div className="session-status" aria-live="polite">
              <span>{statusText}</span>
              <strong>{attended} / {total} {t('checked in')}</strong>
            </div>
            {open && session === open && (
              <p className="b1id-hint">{t('Students can now check in from the student view. Check-ins after')} {LATE_AFTER_MINUTES} {t('minutes are marked late.')}</p>
            )}
            {viewingPast && <p className="b1id-hint">{t('You are editing a past session. Changes are marked as edited.')}</p>}

            <dl className="b1id-stats">
              {(['present', 'late', 'absent', 'excused', 'waiting'] as DisplayStatus[]).map(key => (
                <div key={key} className={`is-${key}`}><dt>{t(statusLabels[key])}</dt><dd>{counts[key]}</dd></div>
              ))}
            </dl>

            <div className="b1id-toolbar">
              <label className="b1id-search">
                <Search size={16} aria-hidden="true" />
                <span className="sr-only">{t('Search students')}</span>
                <input type="search" value={query} placeholder={t('Search by name or ID')} onChange={event => setQuery(event.target.value)} />
              </label>
              <div className="b1id-chips" role="group" aria-label={t('Filter by status')}>
                {filters.map(key => (
                  <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>
                    {t(key === 'all' ? 'All' : statusLabels[key])}
                  </button>
                ))}
              </div>
            </div>

            <ul className="class-roster b1id-roster">
              <AnimatePresence initial={false}>
                {roster.map(student => {
                  const record = session?.records[student.id]
                  const status = statusOf(session, student.id)
                  return (
                    <motion.li key={student.id} layout="position" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                      <span className="b1id-person">
                        <Avatar name={student.name} />
                        <span>
                          <strong>{student.name}</strong>
                          <small>
                            {student.id}
                            {record && <> · {format.time(record.at)} · <MethodTag method={record.method} /></>}
                            {record?.edited && <> · <em>{t('edited')}</em></>}
                          </small>
                        </span>
                      </span>
                      <span className="b1id-row-end">
                        <StatusPill status={status} />
                        {session && (
                          <select
                            aria-label={`${t('Change attendance')} · ${student.name}`}
                            value={record?.status ?? (session.closedAt ? 'absent' : '')}
                            onChange={event => setStatus(session.id, student.id, (event.target.value || null) as Status | null)}
                          >
                            {!session.closedAt && <option value="">{t('Waiting')}</option>}
                            {editable.map(key => <option key={key} value={key}>{t(statusLabels[key])}</option>)}
                          </select>
                        )}
                      </span>
                    </motion.li>
                  )
                })}
              </AnimatePresence>
              {!roster.length && <li className="roster-note">{t('No students match this filter.')}</li>}
            </ul>
            {!session && <p className="b1id-hint">{t('Open check-in to start recording attendance for this class.')}</p>}
          </div>
          <p className="panel-foot">{t('Fictional students. Instructors can correct any check-in by hand.')}</p>
        </section>

        <section className="b1id-card" aria-labelledby="history-title">
          <h2 id="history-title"><History size={18} aria-hidden="true" />{t('Session history')}</h2>
          {history.length ? (
            <ul className="b1id-history">
              {history.map(item => {
                const result = summarize(item, course)
                const rate = Math.round((result.attended / result.total) * 100)
                const active = item.id === session?.id
                return (
                  <li key={item.id} className={active ? 'is-active' : undefined}>
                    <span>
                      <strong>{format.date(item.openedAt)}</strong>
                      <small>{format.time(item.openedAt)}{item.closedAt ? ` – ${format.time(item.closedAt)}` : ` · ${t('Check-in open')}`}</small>
                    </span>
                    <span className="b1id-rate" aria-label={`${rate}%`}><span style={{ width: `${rate}%` }} /></span>
                    <span className="b1id-rate-text">{result.attended}/{result.total}</span>
                    <button type="button" className="b1id-link" aria-current={active || undefined} onClick={() => go({ session: item.id })}>
                      {t(active ? 'Viewing' : 'View')}
                    </button>
                  </li>
                )
              })}
            </ul>
          ) : <p className="roster-note">{t('No sessions yet.')}</p>}
        </section>
      </div>
    </div>
  )
}
