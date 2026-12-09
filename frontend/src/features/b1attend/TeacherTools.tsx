import { useEffect, useState } from 'react'
import { AlertTriangle, Check, Download, Inbox, UserPlus, X } from 'lucide-react'
import { findUniversity, isValidStudentId, normalizeStudentId } from '../account/universities'
import { findCourse, type Course, type Session } from './data/mock'
import {
  addToRoster, decideExcuse, findStudent, joinedAt, rosterOf, statusOf, studentRate, useExcuses, useLinked,
} from './data/store'
import { statusLabels, useFormat } from './format'
import { useB1attendLanguage as useLanguage } from './i18n'
import { Avatar } from './ui'
import { decideRequest, fetchCandidates, usePendingRequests, type Candidate, type PendingRequest } from './data/requests'

/** GUESS: below this attendance rate, or after this many absences in a row, a student needs attention. */
export const AT_RISK_RATE = 70
export const AT_RISK_STREAK = 2

/** Students who are slipping: low attendance rate or several absences in a row. */
export function AtRisk({ course, sessions }: { course: Course; sessions: Session[] }) {
  const { t } = useLanguage()
  const linked = useLinked()
  const closed = sessions.filter(item => item.courseId === course.id && item.closedAt).sort((a, b) => b.openedAt - a.openedAt)
  const rows = rosterOf(course, linked).flatMap(id => {
    const joined = joinedAt(course.id, id)
    const rate = studentRate(sessions, course.id, id, joined)
    let streak = 0
    for (const item of closed) {
      if ((item.closedAt ?? 0) < joined) break
      if (statusOf(item, id) !== 'absent') break
      streak += 1
    }
    const low = rate && rate.rate < AT_RISK_RATE
    if (!low && streak < AT_RISK_STREAK) return []
    return [{ id, name: findStudent(id, linked)?.name ?? id, rate, streak }]
  })
  return (
    <section className="b1attend-card" aria-labelledby="risk-title">
      <h2 id="risk-title"><AlertTriangle size={18} aria-hidden="true" />{t('Students to watch')}</h2>
      <p className="b1attend-muted">{t('Attendance below {rate}% or {streak}+ absences in a row.').replace('{rate}', String(AT_RISK_RATE)).replace('{streak}', String(AT_RISK_STREAK))}</p>
      {rows.length ? (
        <ul className="b1attend-risk">
          {rows.map(row => (
            <li key={row.id}>
              <Avatar name={row.name} />
              <span><strong>{row.name}</strong><small>{row.id}</small></span>
              <span className="b1attend-risk-tags">
                {row.rate && row.rate.rate < AT_RISK_RATE && <em>{row.rate.rate}% · {row.rate.attended}/{row.rate.total}</em>}
                {row.streak >= AT_RISK_STREAK && <em>{t('{n} absences in a row').replace('{n}', String(row.streak))}</em>}
              </span>
            </li>
          ))}
        </ul>
      ) : <p className="roster-note">{t('Everyone is on track.')}</p>}
    </section>
  )
}

/** Excused-absence requests from students of this teacher's classes. */
export function ExcuseInbox({ courseIds }: { courseIds: string[] }) {
  const { t } = useLanguage()
  const format = useFormat()
  const excuses = useExcuses()
  const linked = useLinked()
  const mine = excuses.filter(item => courseIds.includes(item.courseId)).sort((a, b) => b.createdAt - a.createdAt)
  const pending = mine.filter(item => item.status === 'pending')
  const decided = mine.filter(item => item.status !== 'pending').slice(0, 5)
  return (
    <section className="b1attend-card" aria-labelledby="inbox-title">
      <h2 id="inbox-title"><Inbox size={18} aria-hidden="true" />{t('Excuse requests')}{pending.length > 0 && <span className="b1attend-count">{pending.length}</span>}</h2>
      {!mine.length && <p className="roster-note">{t('No requests yet. Students send them from their dashboard.')}</p>}
      <ul className="b1attend-requests">
        {[...pending, ...decided].map(item => {
          const course = findCourse(item.courseId)
          return (
            <li key={item.id} className={`is-${item.status}`}>
              <span>
                <strong>{findStudent(item.studentId, linked)?.name ?? item.studentId}</strong>
                <small>{course?.code} · {format.date(new Date(`${item.date}T12:00:00`).getTime())}</small>
                <q>{item.reason}</q>
              </span>
              {item.status === 'pending' ? (
                <span className="b1attend-request-actions">
                  <button type="button" className="b1attend-btn" onClick={() => decideExcuse(item.id, true)}><Check size={15} aria-hidden="true" />{t('Approve')}</button>
                  <button type="button" className="b1attend-btn is-outline" onClick={() => decideExcuse(item.id, false)}><X size={15} aria-hidden="true" />{t('Reject')}</button>
                </span>
              ) : <span className={`b1attend-request-state is-${item.status}`}>{t(item.status === 'approved' ? 'Approved' : 'Rejected')}</span>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/**
 * Adds a student by university and student ID. Only students who registered for B1Attend on BioOne are found
 * (the backend checks the ID), so the class roster is exactly the gallery the camera searches.
 */
export function AddStudent({ course, onDone, onAdded }: { course: Course; onDone: () => void; onAdded?: () => void }) {
  const { t } = useLanguage()
  const university = course.university // a class only takes students of its own university
  const [studentId, setStudentId] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null)
  const uni = findUniversity(university)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!isValidStudentId(university, studentId)) return setMessage({ text: uni?.rule ?? 'Choose your university.', ok: false })
    setBusy(true)
    const result = await addToRoster(course.id, university, normalizeStudentId(studentId))
    setBusy(false)
    if (!('student' in result)) {
      return setMessage({ ok: false, text: result.kind === 'network' ? 'Cannot reach the BioOne backend.'
        : 'No B1Attend student with this ID. The student must register on BioOne (B1Attend) and enroll a palm first.' })
    }
    if (result.kind === 'already') return setMessage({ ok: false, text: 'This student is already in the class.' })
    setMessage({ ok: true, text: `${t('Student added to the class.')} ${result.student.name} · ${result.student.id}` })
    setStudentId('')
    onAdded?.()
  }

  return (
    <form className="b1attend-add" onSubmit={submit}>
      <p className="b1attend-label"><UserPlus size={15} aria-hidden="true" /> {t('Add a student to {course}').replace('{course}', course.code)}</p>
      <div className="b1attend-add-row">
        <p className="b1attend-muted"><strong>{uni?.short}</strong> · {t('This class takes students of its own university only.')}</p>
        <label className="b1attend-field">{t('Student ID')}
          <input value={studentId} placeholder={uni?.example} autoCapitalize="characters" autoComplete="off" autoFocus
            onChange={event => { setStudentId(event.target.value); setMessage(null) }} />
        </label>
      </div>
      <small className="b1attend-muted">{t('Only students registered for B1Attend on BioOne can be added.')} {t(uni?.rule ?? '')}</small>
      {message && <p className={message.ok ? 'b1attend-ok' : 'b1attend-error'} role="status">{t(message.text)}</p>}
      <div className="b1attend-add-actions">
        <button className="b1attend-btn" disabled={busy}><UserPlus size={15} aria-hidden="true" />{t(busy ? 'Searching…' : 'Add student')}</button>
        <button type="button" className="b1attend-ghost" onClick={onDone}>{t('Done')}</button>
      </div>
      <Candidates course={course} onAdded={onAdded} />
    </form>
  )
}

/** Everyone registered for B1Attend at this university and not on the class yet: add with one tap, no student ID to type. */
function Candidates({ course, onAdded }: { course: Course; onAdded?: () => void }) {
  const { t } = useLanguage()
  const [list, setList] = useState<Candidate[] | null>(null)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState('')
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let alive = true
    const timer = setTimeout(() => { void fetchCandidates(course.id, query).then(result => { if (alive) setList(result) }) }, query ? 300 : 0)
    return () => { alive = false; clearTimeout(timer) }
  }, [course.id, query, tick])

  async function add(student: Candidate) {
    setBusy(student.user_id)
    await addToRoster(course.id, course.university, student.student_id)
    setBusy('')
    setTick(value => value + 1)
    onAdded?.()
  }

  return (
    <div className="b1attend-candidates">
      <p className="b1attend-label">{t('Registered students not on this class')}</p>
      <input type="search" value={query} placeholder={t('Search by name or ID')} onChange={event => setQuery(event.target.value)} aria-label={t('Search students')} />
      {list === null ? <p className="b1attend-muted">{t('Loading…')}</p> : list.length === 0
        ? <p className="roster-note">{t('Nobody else has registered for B1Attend at this university yet.')}</p>
        : (
          <ul>
            {list.map(student => (
              <li key={student.user_id}>
                <span><strong>{student.full_name}</strong><small>{student.student_id}</small></span>
                <button type="button" className="b1attend-btn is-small" disabled={busy === student.user_id} onClick={() => void add(student)}><UserPlus size={14} aria-hidden="true" />{t('Add')}</button>
              </li>
            ))}
          </ul>
        )}
    </div>
  )
}

const letter: Record<string, string> = { present: 'present', late: 'late', absent: 'absent', excused: 'excused', waiting: 'waiting' }

/** Students × sessions grid for the whole course, plus a CSV of all of it. */
export function AttendanceMatrix({ course, sessions }: { course: Course; sessions: Session[] }) {
  const { t } = useLanguage()
  const format = useFormat()
  const linked = useLinked()
  const columns = sessions.filter(item => item.courseId === course.id).sort((a, b) => a.openedAt - b.openedAt)
  const roster = rosterOf(course, linked)

  function exportAll() {
    const header = ['student_id', 'name', ...columns.map(item => new Date(item.openedAt).toISOString().slice(0, 10)), 'rate_percent']
    const lines = [header.join(',')]
    roster.forEach(id => {
      const joined = joinedAt(course.id, id)
      const rate = studentRate(sessions, course.id, id, joined)
      lines.push([id, `"${findStudent(id, linked)?.name ?? ''}"`, ...columns.map(item => ((item.closedAt ?? Infinity) < joined ? '' : statusOf(item, id))), rate ? String(rate.rate) : ''].join(','))
    })
    const blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `${course.id}-attendance.csv`
    link.click()
    URL.revokeObjectURL(link.href)
  }

  return (
    <div className="b1attend-matrix-wrap">
      <div className="b1attend-matrix-tools">
        <span className="b1attend-legend">
          {(['present', 'late', 'absent', 'excused'] as const).map(key => <span key={key} className={`b1attend-cell is-${key}`}>{t(statusLabels[key])}</span>)}
        </span>
        <button type="button" className="b1attend-btn is-outline" onClick={exportAll}><Download size={15} aria-hidden="true" />{t('Export all sessions CSV')}</button>
      </div>
      <div className="b1attend-matrix-scroll">
        <table className="b1attend-matrix">
          <thead>
            <tr>
              <th scope="col">{t('Student')}</th>
              {columns.map(item => <th key={item.id} scope="col" title={format.date(item.openedAt)}>{new Date(item.openedAt).getMonth() + 1}/{new Date(item.openedAt).getDate()}</th>)}
            </tr>
          </thead>
          <tbody>
            {roster.map(id => (
              <tr key={id}>
                <th scope="row">{findStudent(id, linked)?.name ?? id}</th>
                {columns.map(item => {
                  if ((item.closedAt ?? Infinity) < joinedAt(course.id, id)) return <td key={item.id} className="b1attend-na">–</td>
                  const status = statusOf(item, id)
                  return <td key={item.id}><span className={`b1attend-dot is-${letter[status]}`} title={t(statusLabels[status])} aria-label={t(statusLabels[status])} /></td>
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!columns.length && <p className="roster-note">{t('No sessions yet.')}</p>}
    </div>
  )
}


/** Teacher: students who asked to join these classes. Approving adds them to the roster at once. */
export function RequestInbox({ courseIds }: { courseIds: string[] }) {
  const { t } = useLanguage()
  const { byCourse, refresh } = usePendingRequests(courseIds)
  const [busy, setBusy] = useState('')
  const all = courseIds.flatMap(id => (byCourse[id] ?? []).map(item => ({ id, item })))

  async function decide(item: PendingRequest, approve: boolean) {
    setBusy(item.id)
    await decideRequest(item, approve)
    setBusy('')
    await refresh()
  }

  return (
    <section className="b1attend-card" aria-labelledby="enroll-inbox">
      <h2 id="enroll-inbox"><UserPlus size={18} aria-hidden="true" />{t('Enrollment requests')}</h2>
      {all.length ? (
        <ul className="b1attend-requests">
          {all.map(({ id, item }) => (
            <li key={item.id}>
              <span>
                <strong>{item.full_name}</strong>
                <small>{item.student_id ?? '—'} · {id}{item.program ? ` · ${t(item.program)}` : ''}</small>
              </span>
              <span className="b1attend-request-actions">
                <button type="button" className="b1attend-btn" disabled={busy === item.id} onClick={() => void decide(item, true)}><Check size={15} aria-hidden="true" />{t('Approve')}</button>
                <button type="button" className="b1attend-btn is-outline" disabled={busy === item.id} onClick={() => void decide(item, false)}><X size={15} aria-hidden="true" />{t('Reject')}</button>
              </span>
            </li>
          ))}
        </ul>
      ) : <p className="roster-note">{t('No pending requests.')}</p>}
    </section>
  )
}
