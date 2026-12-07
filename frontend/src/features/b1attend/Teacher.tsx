import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { BarChart3, ClipboardList, Download, History, Lock, LockOpen, Camera, Search, UserMinus, UserPlus } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { useB1attendLanguage as useLanguage } from './i18n'
import { coursesOfTeacher, findTeacher, isToday, type Course, type DisplayStatus, type Session, type Status } from './data/mock'
import {
  closeSession, findStudent, joinedAt, openSession, openSessionFor, removeFromRoster, rosterOf, sessionsFor, setStatus, statusOf, studentRate,
  summarize, useBackendError, useCourseSync, useExcuses, useLinked, useRosterEdits, useSessions,
} from './data/store'
import { Scanner } from './checkin/Terminal'
import { AddStudent, AtRisk, AttendanceMatrix, ExcuseInbox, RequestInbox } from './TeacherTools'
import { statusLabels, useFormat } from './format'
import { Avatar, EnrolledBadges, MethodTag, Schedule, StatusPill } from './ui'

const filters: (DisplayStatus | 'all')[] = ['all', 'waiting', 'present', 'late', 'absent', 'excused']
const editable: Status[] = ['present', 'late', 'absent', 'excused']

export function Teacher({ teacherId }: { teacherId: string }) {
  const { t } = useLanguage()
  const format = useFormat()
  const sessions = useSessions()
  const linked = useLinked()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<DisplayStatus | 'all'>('all')
  const [editing, setEditing] = useState(false)
  const [cameraOpen, setCameraOpen] = useState(false)
  useExcuses() // re-render when excuse decisions change statuses
  useRosterEdits()
  const offline = useBackendError()

  const myCourses = coursesOfTeacher(teacherId)
  useCourseSync(myCourses.map(item => item.id)) // rosters and attendance live on the server
  const teacher = findTeacher(teacherId)
  const course = myCourses.find(item => item.id === params.get('course')) ?? myCourses.find(item => isToday(item)) ?? myCourses[0]
  const history = course ? sessionsFor(sessions, course.id) : []
  if (!course) return <p className="roster-note">{t('No classes are assigned to this account yet.')}</p>

  const open = openSessionFor(sessions, course.id)
  const session = history.find(item => item.id === params.get('session')) ?? open ?? history[0]
  const viewingPast = Boolean(session && session !== open && params.get('session'))
  const roster = rosterOf(course, linked, session)
  const { counts, attended, total } = summarize(session, roster)

  const visible = roster
    .map(id => findStudent(id, linked)!)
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
    <div className="b1attend-grid">
      <aside className="b1attend-side" aria-labelledby="my-classes">
        <p className="b1attend-label" id="my-classes">{t('My classes')}</p>
        <ul className="b1attend-course-list">
          {myCourses.map(item => {
            const live = openSessionFor(sessions, item.id)
            return (
              <li key={item.id}>
                <Link to={`?course=${item.id}`} replace className={`b1attend-course${item.id === course.id ? ' is-active' : ''}`}
                  aria-current={item.id === course.id ? 'page' : undefined}>
                  <span className="course-code">{item.code}{isToday(item) && <em className="b1attend-today">{t('Today')}</em>}</span>
                  <strong>{t(item.title)}</strong>
                  <small><Schedule course={item} /></small>
                  {live && <span className="b1attend-live">{t('Check-in open')}</span>}
                </Link>
              </li>
            )
          })}
        </ul>
        {teacher && <p className="b1attend-muted b1attend-side-note">{t(teacher.department)}</p>}
      </aside>

      <div className="b1attend-main">
        <section className="service-panel attendance-panel" aria-labelledby="session-title">
          <div className="panel-bar">
            <span><ClipboardList size={18} aria-hidden="true" /> {course.code}</span>
            <span>{t(course.room)}</span>
          </div>
          <div className="panel-body">
            <div className="class-header">
              <div>
                <p className="course-code">{t(course.room)} · {total} {t('students')}</p>
                <h2 id="session-title">{t(course.title)}</h2>
              </div>
              <div className="b1attend-header-actions">
              <button type="button" className="b1attend-btn is-outline" aria-pressed={editing} onClick={() => setEditing(value => !value)}>
                <UserPlus size={16} aria-hidden="true" />{t(editing ? 'Done adding' : 'Add students')}
              </button>
              {open && session === open
                ? <button type="button" className="b1attend-btn is-outline" onClick={() => closeSession(open.id)}><Lock size={16} aria-hidden="true" />{t('Close check-in')}</button>
                : <button type="button" className="b1attend-btn" onClick={async () => { const opened = await openSession(course.id); if (opened) { go({ session: opened.id }); setCameraOpen(true) } }}><LockOpen size={16} aria-hidden="true" />{t(open ? 'Back to open session' : 'Open check-in')}</button>}
              </div>
            </div>
            {offline && <p className="b1attend-error" role="alert">{t('Cannot reach the BioOne backend.')}</p>}
            {(editing || total === 0) && <AddStudent key={course.id} course={course} onDone={() => setEditing(false)} onAdded={() => setEditing(true)} />}

            <div className="session-status" aria-live="polite">
              <span>{statusText}</span>
              <strong>{attended} / {total} {t('checked in')}</strong>
            </div>
            {open && session === open && cameraOpen && total === 0 && (
              <p className="b1attend-hint">{t('Add students first: the camera searches only the students on this class roster.')}</p>
            )}
            {open && session === open && cameraOpen && total > 0 && (
              <div className="b1attend-cam-roster">
                <Scanner key={open.id} course={course} onLeave={() => setCameraOpen(false)} />
              </div>
            )}
            {open && session === open && !cameraOpen && (
              <button type="button" className="b1attend-btn" onClick={() => setCameraOpen(true)}><Camera size={16} aria-hidden="true" />{t('Open camera')}</button>
            )}
            {viewingPast && <p className="b1attend-hint">{t('You are editing a past session. Changes are marked as edited.')}</p>}

            <dl className="b1attend-stats">
              {(['present', 'late', 'absent', 'excused', 'waiting'] as DisplayStatus[]).map(key => (
                <div key={key} className={`is-${key}`}><dt>{t(statusLabels[key])}</dt><dd>{counts[key]}</dd></div>
              ))}
            </dl>

            <div className="b1attend-toolbar">
              <label className="b1attend-search">
                <Search size={16} aria-hidden="true" />
                <span className="sr-only">{t('Search students')}</span>
                <input type="search" value={query} placeholder={t('Search by name or ID')} onChange={event => setQuery(event.target.value)} />
              </label>
              <div className="b1attend-chips" role="group" aria-label={t('Filter by status')}>
                {filters.map(key => (
                  <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>
                    {t(key === 'all' ? 'All' : statusLabels[key])}
                  </button>
                ))}
              </div>
            </div>

            <ul className="class-roster b1attend-roster">
              <AnimatePresence initial={false}>
                {visible.map(student => {
                  const record = session?.records[student.id]
                  return (
                    <motion.li key={student.id} layout="position" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                      <span className="b1attend-person">
                        <Avatar name={student.name} />
                        <span>
                          <strong>{student.name}<EnrolledBadges enrolled={student.enrolled} real={Boolean(student.userId)} /></strong>
                          <small>
                            {student.id}
                            {record && <> · {format.time(record.at)} · <MethodTag method={record.method} /></>}
                            {record?.edited && <> · <em>{t('edited')}</em></>}
                          </small>
                        </span>
                      </span>
                      <span className="b1attend-row-end">
                        <StatusPill status={statusOf(session, student.id)} />
                        <button type="button" className="b1attend-icon-btn" aria-label={`${t('Remove from class')} · ${student.name}`} title={t('Remove from class')}
                          onClick={() => {
                            if (window.confirm(t('Remove {name} from {course}? Past attendance is kept.').replace('{name}', student.name).replace('{course}', course.code))) {
                              void removeFromRoster(course.id, student.id)
                            }
                          }}>
                          <UserMinus size={16} aria-hidden="true" />
                        </button>
                        {session && (
                          <select aria-label={`${t('Change attendance')} · ${student.name}`}
                            value={record?.status ?? (session.closedAt ? 'absent' : '')}
                            onChange={event => setStatus(session.id, student.id, (event.target.value || null) as Status | null)}>
                            {!session.closedAt && <option value="">{t('Waiting')}</option>}
                            {editable.map(key => <option key={key} value={key}>{t(statusLabels[key])}</option>)}
                          </select>
                        )}
                      </span>
                    </motion.li>
                  )
                })}
              </AnimatePresence>
              {!visible.length && <li className="roster-note">{t('No students match this filter.')}</li>}
            </ul>
            {!session && <p className="b1attend-hint">{t('Open check-in to start recording attendance for this class.')}</p>}
          </div>
          <p className="panel-foot">{t('Students registered on BioOne. Palm and face badges show who has enrolled a biometric template.')}</p>
        </section>

        <RequestInbox courseIds={myCourses.map(item => item.id)} />

        <div className="b1attend-two">
          <AtRisk course={course} sessions={sessions} />
          <ExcuseInbox courseIds={myCourses.map(item => item.id)} />
        </div>

        <section className="b1attend-card" aria-labelledby="history-title">
          <h2 id="history-title"><History size={18} aria-hidden="true" />{t('Session history')}</h2>
          {history.length ? (
            <ul className="b1attend-history">
              {history.map(item => {
                const result = summarize(item, rosterOf(course, linked, item))
                const rate = result.total ? Math.round((result.attended / result.total) * 100) : 0
                const active = item.id === session?.id
                return (
                  <li key={item.id} className={active ? 'is-active' : undefined}>
                    <span>
                      <strong>{format.date(item.openedAt)}</strong>
                      <small>{format.time(item.openedAt)}{item.closedAt ? ` – ${format.time(item.closedAt)}` : ` · ${t('Check-in open')}`}</small>
                    </span>
                    <span className="b1attend-rate" aria-label={`${rate}%`}><span style={{ width: `${rate}%` }} /></span>
                    <span className="b1attend-rate-text">{result.attended}/{result.total}</span>
                    <button type="button" className="b1attend-link" aria-current={active || undefined} onClick={() => go({ session: item.id })}>
                      {t(active ? 'Viewing' : 'View')}
                    </button>
                  </li>
                )
              })}
            </ul>
          ) : <p className="roster-note">{t('No sessions yet.')}</p>}
        </section>

        <Report course={course} session={session} sessions={sessions} />
      </div>
    </div>
  )
}

/** Per-student attendance rate for the course, plus a CSV of the selected session. */
function Report({ course, session, sessions }: { course: Course; session: Session | undefined; sessions: Session[] }) {
  const { t } = useLanguage()
  const format = useFormat()
  const linked = useLinked()
  const [view, setView] = useState<'rates' | 'grid'>('rates')
  const rows = rosterOf(course, linked)
    .map(id => {
      const student = findStudent(id, linked)!
      const joined = joinedAt(course.id, id)
      return { student, rate: studentRate(sessions, course.id, id, joined) }
    })
    .sort((a, b) => (a.rate?.rate ?? 101) - (b.rate?.rate ?? 101))

  function exportCsv() {
    if (!session) return
    const lines = [['student_id', 'name', 'status', 'method', 'time', 'edited'].join(',')]
    rosterOf(course, linked, session).forEach(id => {
      const record = session.records[id]
      const name = findStudent(id, linked)?.name ?? ''
      lines.push([id, `"${name}"`, statusOf(session, id), record?.method ?? '', record ? format.time(record.at) : '', record?.edited ? 'yes' : ''].join(','))
    })
    const blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `${course.id}-${new Date(session.openedAt).toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(link.href)
  }

  return (
    <section className="b1attend-card" aria-labelledby="report-title">
      <div className="b1attend-card-head">
        <h2 id="report-title"><BarChart3 size={18} aria-hidden="true" />{t('Attendance report')}</h2>
        <button type="button" className="b1attend-btn is-outline" disabled={!session} onClick={exportCsv}>
          <Download size={15} aria-hidden="true" />{t('Export session CSV')}
        </button>
      </div>
      <div className="b1attend-chips" role="radiogroup" aria-label={t('Report view')}>
        <button type="button" role="radio" aria-checked={view === 'rates'} aria-pressed={view === 'rates'} onClick={() => setView('rates')}>{t('Rate per student')}</button>
        <button type="button" role="radio" aria-checked={view === 'grid'} aria-pressed={view === 'grid'} onClick={() => setView('grid')}>{t('All sessions grid')}</button>
      </div>
      {view === 'grid' ? <AttendanceMatrix course={course} sessions={sessions} /> : <>
      <p className="b1attend-muted">{t('Lowest attendance first, across closed sessions of this class.')}</p>
      <ul className="b1attend-rates">
        {rows.map(({ student, rate }) => (
          <li key={student.id} className={rate && rate.rate < 70 ? 'is-low' : undefined}>
            <span><span className="course-code">{student.id}</span><strong>{student.name}</strong></span>
            <span className="b1attend-rate" aria-hidden="true"><span style={{ width: `${rate?.rate ?? 0}%` }} /></span>
            <span className="b1attend-rate-text">{rate ? `${rate.rate}% · ${rate.attended}/${rate.total}` : '—'}</span>
          </li>
        ))}
      </ul>
      </>}
    </section>
  )
}
