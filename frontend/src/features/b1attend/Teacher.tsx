import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { BarChart3, CalendarDays, ClipboardList, Download, Lock, LockOpen, Camera, Search, UserMinus, UserPlus } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { useB1attendLanguage as useLanguage } from './i18n'
import { coursesOfTeacher, findTeacher, isToday, SESSION_KINDS, type Course, type DisplayStatus, type Session, type SessionKind, type Status } from './data/mock'
import {
  addSessionOn, closeSession, findStudent, joinedAt, openSession, openSessionFor, removeFromRoster, rosterOf, sessionsFor, setStatus, statusOf, studentRate,
  summarize, useBackendError, wasHeld, useCourseSync, useExcuses, useLinked, useRosterEdits, useSessions,
} from './data/store'
import { Scanner } from './checkin/Terminal'
import { buildTerm, dateKey, monthGroups, sessionInWeek, weekKeyOf, type Term } from './data/term'
import { findUniversity } from '../account/universities'
import { AddStudent, AtRisk, AttendanceMatrix, ExcuseInbox, RequestInbox } from './TeacherTools'
import { kindLabels, statusLabels, useFormat } from './format'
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
  const [now] = useState(() => Date.now())
  useExcuses() // re-render when excuse decisions change statuses
  useRosterEdits()
  const offline = useBackendError()

  const myCourses = coursesOfTeacher(teacherId)
  useCourseSync(myCourses.map(item => item.id)) // rosters and attendance live on the server
  const teacher = findTeacher(teacherId)
  const course = myCourses.find(item => item.id === params.get('course')) ?? myCourses.find(item => isToday(item)) ?? myCourses[0]
  const mine = course ? sessionsFor(sessions, course.id) : []
  if (!course) return <p className="roster-note">{t('No classes are assigned to this account yet.')}</p>

  // What the teacher is looking at: one type (lecture / lab / seminar) in one of the 16 term weeks.
  // The student's table reads the very same rows with the same week rule (data/term.ts).
  const open = openSessionFor(sessions, course.id)
  const kindParam = params.get('kind') as SessionKind | null
  const viewKind: SessionKind = kindParam && SESSION_KINDS.includes(kindParam) ? kindParam : open?.kind ?? mine[0]?.kind ?? 'lecture'
  const dateParam = params.get('date')
  const picked = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? new Date(Number(dateParam.slice(0, 4)), Number(dateParam.slice(5, 7)) - 1, Number(dateParam.slice(8, 10))).getTime() : null
  const latestOfKind = mine.find(item => item.kind === viewKind)
  // Any calendar day can be chosen: nothing here depends on the timetable, the term or today's date.
  const viewMs = picked !== null && !Number.isNaN(picked) ? picked : open && open.kind === viewKind ? open.openedAt : latestOfKind?.openedAt ?? now
  const viewDate = dateKey(new Date(viewMs))
  const viewWeek = weekKeyOf(viewMs)
  const term = buildTerm([...mine.map(item => item.openedAt), viewMs]) // the student's table builds its weeks the same way
  const session = sessionInWeek(mine, viewKind, viewWeek)
  const viewingPast = Boolean(session && session !== open)
  const roster = rosterOf(course, linked) // everyone on the class: a student with no record that day shows as absent, as in their own table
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
        {teacher && <p className="b1attend-muted b1attend-side-note">{findUniversity(teacher.university)?.short} · {t(teacher.department)}</p>}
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
                : <>
                  <button type="button" className="b1attend-btn" onClick={async () => { const opened = await openSession(course.id, viewKind); if (opened) { go({ kind: opened.kind, date: dateKey(new Date(opened.openedAt)) }); setCameraOpen(true) } }}><LockOpen size={16} aria-hidden="true" />{t('Open check-in')}</button>
                </>}
              </div>
            </div>
            {offline && <p className="b1attend-error" role="alert">{t('Cannot reach the BioOne backend.')}</p>}
            {(editing || total === 0) && <AddStudent key={course.id} course={course} onDone={() => setEditing(false)} onAdded={() => setEditing(true)} />}

            <DatePicker term={term} viewKind={viewKind} viewWeek={viewWeek} viewDate={viewDate} mine={mine}
              onPick={next => go({ kind: next.kind, date: next.date })} />

            <div className="session-status" aria-live="polite">
              <span>{statusText}</span>
              <strong>{attended} / {total} {t('checked in')}</strong>
              {open && session === open && (
                <button type="button" className="b1attend-btn is-close" onClick={() => { closeSession(open.id); setCameraOpen(false) }}>
                  <Lock size={15} aria-hidden="true" />{t('Close check-in')}
                </button>
              )}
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
                            value={record?.status ?? (wasHeld(session) ? 'absent' : '')}
                            onChange={event => setStatus(session.id, student.id, (event.target.value || null) as Status | null)}>
                            {!wasHeld(session) && <option value="">{t('Waiting')}</option>}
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
            {!session && (
              <div className="b1attend-hint">
                <p>{t('No {type} was recorded on this date.').replace('{type}', t(kindLabels[viewKind]).toLowerCase())}</p>
                <button type="button" className="b1attend-btn is-outline" onClick={() => void addSessionOn(course.id, viewKind, viewDate)}>
                  <CalendarDays size={16} aria-hidden="true" />{t('Record this date')} · {viewDate}
                </button>
              </div>
            )}
          </div>
          <p className="panel-foot">{t('Students registered on BioOne. Palm and face badges show who has enrolled a biometric template.')}</p>
        </section>

        <RequestInbox courseIds={myCourses.map(item => item.id)} />

        <div className="b1attend-two">
          <AtRisk course={course} sessions={sessions} />
          <ExcuseInbox courseIds={myCourses.map(item => item.id)} />
        </div>

        <Report course={course} session={session} sessions={sessions} />
      </div>
    </div>
  )
}

/** Pick what to look at: a type (lecture / lab / seminar) and ANY date, by typing it or tapping a week. A dot marks weeks with a recorded session. */
function DatePicker({ term, viewKind, viewWeek, viewDate, mine, onPick }: { term: Term; viewKind: SessionKind; viewWeek: string; viewDate: string; mine: Session[]; onPick: (next: { kind: SessionKind; date: string }) => void }) {
  const { t, language } = useLanguage()
  const months = monthGroups(term, language)
  return (
    <div className="b1attend-datepick">
      <div className="b1attend-datepick-top">
        <div className="b1attend-chips" role="radiogroup" aria-label={t('Session type')}>
          {SESSION_KINDS.map(item => (
            <button key={item} type="button" role="radio" aria-checked={viewKind === item} aria-pressed={viewKind === item} onClick={() => onPick({ kind: item, date: viewDate })}>
              {t(kindLabels[item])}
            </button>
          ))}
        </div>
        <label className="b1attend-datefield">{t('Any date')}
          <input type="date" value={viewDate} onChange={event => { if (event.target.value) onPick({ kind: viewKind, date: event.target.value }) }} />
        </label>
      </div>
      <div className="b1attend-weekpick-scroll">
        <table className="b1attend-weekpick">
          <thead>
            <tr>{months.map(month => <th key={month.key} colSpan={month.span} scope="colgroup">{month.label}</th>)}</tr>
          </thead>
          <tbody>
            <tr>
              {term.weeks.map((week, index) => {
                const key = term.keys[index]
                const has = Boolean(sessionInWeek(mine, viewKind, key))
                return (
                  <td key={key}>
                    <button type="button" aria-pressed={viewWeek === key} className={has ? 'has-session' : undefined}
                      aria-label={`${week.getMonth() + 1}/${week.getDate()}`} onClick={() => onPick({ kind: viewKind, date: key })}>
                      {week.getDate()}
                    </button>
                  </td>
                )
              })}
            </tr>
          </tbody>
        </table>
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
