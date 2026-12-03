import { useState } from 'react'
import { AlertTriangle, Check, Download, Inbox, UserPlus, X } from 'lucide-react'
import { findUniversity, isValidStudentId, normalizeStudentId, universities } from '../account/universities'
import { findCourse, type Course, type Session } from './data/mock'
import {
  addToRoster, decideExcuse, findStudent, joinedAt, rosterOf, statusOf, studentRate, useExcuses, useLinked, type AddResult,
} from './data/store'
import { statusLabels, useFormat } from './format'
import { useB1idLanguage as useLanguage } from './i18n'
import { Avatar } from './ui'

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
    <section className="b1id-card" aria-labelledby="risk-title">
      <h2 id="risk-title"><AlertTriangle size={18} aria-hidden="true" />{t('Students to watch')}</h2>
      <p className="b1id-muted">{t('Attendance below {rate}% or {streak}+ absences in a row.').replace('{rate}', String(AT_RISK_RATE)).replace('{streak}', String(AT_RISK_STREAK))}</p>
      {rows.length ? (
        <ul className="b1id-risk">
          {rows.map(row => (
            <li key={row.id}>
              <Avatar name={row.name} />
              <span><strong>{row.name}</strong><small>{row.id}</small></span>
              <span className="b1id-risk-tags">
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
    <section className="b1id-card" aria-labelledby="inbox-title">
      <h2 id="inbox-title"><Inbox size={18} aria-hidden="true" />{t('Excuse requests')}{pending.length > 0 && <span className="b1id-count">{pending.length}</span>}</h2>
      {!mine.length && <p className="roster-note">{t('No requests yet. Students send them from their dashboard.')}</p>}
      <ul className="b1id-requests">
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
                <span className="b1id-request-actions">
                  <button type="button" className="b1id-btn" onClick={() => decideExcuse(item.id, true)}><Check size={15} aria-hidden="true" />{t('Approve')}</button>
                  <button type="button" className="b1id-btn is-outline" onClick={() => decideExcuse(item.id, false)}><X size={15} aria-hidden="true" />{t('Reject')}</button>
                </span>
              ) : <span className={`b1id-request-state is-${item.status}`}>{t(item.status === 'approved' ? 'Approved' : 'Rejected')}</span>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Adds a student to the class by university and student ID (checked against that university's format). */
export function AddStudent({ course, onDone }: { course: Course; onDone: () => void }) {
  const { t } = useLanguage()
  const [university, setUniversity] = useState('num')
  const [studentId, setStudentId] = useState('')
  const [name, setName] = useState('')
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null)
  const uni = findUniversity(university)
  const id = normalizeStudentId(studentId)
  const known = id ? findStudent(id) : undefined

  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!isValidStudentId(university, studentId)) return setMessage({ text: uni?.rule ?? 'Choose your university.', ok: false })
    if (!known && name.trim().length < 2) return setMessage({ text: 'Enter the student name.', ok: false })
    const result: AddResult = addToRoster(course.id, { id, name: known?.name ?? name.trim(), university })
    setMessage({ text: result === 'already' ? 'This student is already in the class.' : 'Student added to the class.', ok: result !== 'already' })
    if (result !== 'already') { setStudentId(''); setName('') }
  }

  return (
    <form className="b1id-add" onSubmit={submit}>
      <p className="b1id-label"><UserPlus size={15} aria-hidden="true" /> {t('Add a student to {course}').replace('{course}', course.code)}</p>
      <div className="b1id-add-row">
        <label className="b1id-field">{t('University')}
          <select value={university} onChange={event => { setUniversity(event.target.value); setMessage(null) }}>
            {universities.map(item => <option key={item.id} value={item.id}>{item.short}</option>)}
          </select>
        </label>
        <label className="b1id-field">{t('Student ID')}
          <input value={studentId} placeholder={uni?.example} autoCapitalize="characters" autoComplete="off"
            onChange={event => { setStudentId(event.target.value); setMessage(null) }} />
        </label>
        <label className="b1id-field">{t('Name')}
          <input value={known?.name ?? name} disabled={Boolean(known)} placeholder={t('e.g. Б. Номин')} onChange={event => setName(event.target.value)} />
        </label>
      </div>
      <small className="b1id-muted">{t(uni?.rule ?? '')}</small>
      {message && <p className={message.ok ? 'b1id-ok' : 'b1id-error'} role="status">{t(message.text)}</p>}
      <div className="b1id-add-actions">
        <button className="b1id-btn"><UserPlus size={15} aria-hidden="true" />{t('Add student')}</button>
        <button type="button" className="b1id-ghost" onClick={onDone}>{t('Done')}</button>
      </div>
    </form>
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
    <div className="b1id-matrix-wrap">
      <div className="b1id-matrix-tools">
        <span className="b1id-legend">
          {(['present', 'late', 'absent', 'excused'] as const).map(key => <span key={key} className={`b1id-cell is-${key}`}>{t(statusLabels[key])}</span>)}
        </span>
        <button type="button" className="b1id-btn is-outline" onClick={exportAll}><Download size={15} aria-hidden="true" />{t('Export all sessions CSV')}</button>
      </div>
      <div className="b1id-matrix-scroll">
        <table className="b1id-matrix">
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
                  if ((item.closedAt ?? Infinity) < joinedAt(course.id, id)) return <td key={item.id} className="b1id-na">–</td>
                  const status = statusOf(item, id)
                  return <td key={item.id}><span className={`b1id-dot is-${letter[status]}`} title={t(statusLabels[status])} aria-label={t(statusLabels[status])} /></td>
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

