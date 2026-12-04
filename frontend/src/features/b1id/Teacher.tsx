import { useState } from 'react'
import { BarChart3, Camera, CameraOff, ClipboardList, Copy, Download, History, Lock, LockOpen, Plus, Search, Trash2, UserMinus } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { CameraCheckin } from './checkin/CameraCheckin'
import { b1id, useResource } from './data/api'
import { LATE_AFTER_MINUTES, statusOf, summarize, type CourseDetail, type DisplayStatus, type Status } from './data/types'
import { statusLabels, useFormat } from './format'
import { useB1idLanguage as useLanguage } from './i18n'
import { Avatar, EnrolledBadges, MethodTag, Schedule, StatusPill } from './ui'

const filters: (DisplayStatus | 'all')[] = ['all', 'waiting', 'present', 'late', 'absent', 'excused']
const editable: Status[] = ['present', 'late', 'absent', 'excused']

/** Teacher dashboard: your own classes only. Create a class, share its code, open check-in and use the camera. */
export function Teacher() {
  const { t } = useLanguage()
  const [params, setParams] = useSearchParams()
  const [creating, setCreating] = useState(false)
  const list = useResource(() => b1id.courses(), 'courses', 5000)
  const courses = list.data ?? []
  const course = courses.find(item => item.id === params.get('course')) ?? courses[0]

  return (
    <div className="b1id-grid">
      <aside className="b1id-side" aria-labelledby="my-classes">
        <p className="b1id-label" id="my-classes">{t('My classes')}</p>
        <ul className="b1id-course-list">
          {courses.map(item => (
            <li key={item.id}>
              <Link to={`?course=${item.id}`} replace className={`b1id-course${item.id === course?.id ? ' is-active' : ''}`} aria-current={item.id === course?.id ? 'page' : undefined}>
                <span className="course-code">{item.code}</span>
                <strong>{item.title}</strong>
                <small><Schedule course={item} /></small>
                <small>{item.students ?? 0} {t('students')}</small>
                {item.openSession && <span className="b1id-live">{t('Check-in open')}</span>}
              </Link>
            </li>
          ))}
        </ul>
        <button type="button" className="b1id-btn is-outline" onClick={() => setCreating(value => !value)}><Plus size={16} aria-hidden="true" />{t('New class')}</button>
        {creating && <NewClass onDone={async id => { setCreating(false); await list.reload(); if (id) setParams({ course: id }, { replace: true }) }} />}
      </aside>

      <div className="b1id-main">
        {list.loading && <p className="b1id-muted">{t('Loading…')}</p>}
        {!list.loading && list.error && <p className="b1id-error" role="alert">{t('Cannot reach the BioOne backend.')}</p>}
        {!list.loading && !list.error && !course && <p className="roster-note">{t('You have no classes yet. Create your first class.')}</p>}
        {course && <CoursePanel key={course.id} courseId={course.id} onCourseChanged={list.reload} onDeleted={async () => { setParams({}, { replace: true }); await list.reload() }} />}
      </div>
    </div>
  )
}

function NewClass({ onDone }: { onDone: (id?: string) => void }) {
  const { t } = useLanguage()
  const [form, setForm] = useState({ code: '', title: '', room: '', schedule: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm(value => ({ ...value, [key]: event.target.value }))
  return (
    <form className="b1id-form" onSubmit={async event => {
      event.preventDefault()
      setBusy(true)
      const result = await b1id.createCourse(form)
      setBusy(false)
      if (result.ok) onDone(result.data.id)
      else setError(result.code)
    }}>
      <label className="b1id-field">{t('Course code')}<input required minLength={2} maxLength={20} value={form.code} onChange={set('code')} placeholder="MATH-201" /></label>
      <label className="b1id-field">{t('Course title')}<input required minLength={2} maxLength={100} value={form.title} onChange={set('title')} /></label>
      <label className="b1id-field">{t('Room')}<input maxLength={40} value={form.room} onChange={set('room')} /></label>
      <label className="b1id-field">{t('Schedule')}<input maxLength={60} value={form.schedule} onChange={set('schedule')} placeholder={t('Mon, Wed 10:00')} /></label>
      {error && <p className="b1id-error" role="alert">{t('Check the form and try again.')}</p>}
      <button className="b1id-btn" disabled={busy}>{t('Create class')}</button>
    </form>
  )
}

function CoursePanel({ courseId, onCourseChanged, onDeleted }: { courseId: string; onCourseChanged: () => void; onDeleted: () => void }) {
  const { t } = useLanguage()
  const format = useFormat()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<DisplayStatus | 'all'>('all')
  const [cameraOpen, setCameraOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const detail = useResource(() => b1id.course(courseId), courseId, 3000)
  const course = detail.data
  if (!course) return <p className="b1id-muted">{detail.error ? t('Cannot reach the BioOne backend.') : t('Loading…')}</p>

  const open = course.sessions.find(item => !item.closedAt)
  const session = course.sessions.find(item => item.id === params.get('session')) ?? open ?? course.sessions[0]
  const viewingPast = Boolean(session && session !== open)
  const ids = course.students.map(s => s.userId)
  const { counts, attended, total } = summarize(session, ids)
  const visible = course.students
    .filter(s => filter === 'all' || statusOf(session, s.userId) === filter)
    .filter(s => `${s.name} ${s.studentId ?? ''}`.toLowerCase().includes(query.trim().toLowerCase()))

  const refresh = async () => { await detail.reload(); onCourseChanged() }
  const act = async (run: () => Promise<unknown>) => { await run(); await refresh() }

  return (
    <>
      <section className="service-panel attendance-panel" aria-labelledby="session-title">
        <div className="panel-bar"><span><ClipboardList size={18} aria-hidden="true" /> {course.code}</span><span>{course.room}</span></div>
        <div className="panel-body">
          <div className="class-header">
            <div>
              <p className="course-code"><Schedule course={course} /> · {total} {t('students')}</p>
              <h2 id="session-title">{course.title}</h2>
            </div>
            <div className="b1id-header-actions">
              {open
                ? <button type="button" className="b1id-btn is-outline" onClick={() => { setCameraOpen(false); void act(() => b1id.closeSession(open.id)) }}><Lock size={16} aria-hidden="true" />{t('Close check-in')}</button>
                : <button type="button" className="b1id-btn" onClick={() => void act(async () => { const r = await b1id.openSession(course.id); if (r.ok) setParams({ course: course.id }, { replace: true }) })}><LockOpen size={16} aria-hidden="true" />{t('Open check-in')}</button>}
              <button type="button" className="b1id-ghost is-danger" onClick={() => { if (window.confirm(t('Delete this class and all its attendance?'))) void b1id.deleteCourse(course.id).then(onDeleted) }}>
                <Trash2 size={15} aria-hidden="true" />{t('Delete class')}
              </button>
            </div>
          </div>

          <div className="b1id-join">
            <span>{t('Join code for students')}:</span><code>{course.joinCode}</code>
            <button type="button" className="b1id-ghost" onClick={() => { void navigator.clipboard?.writeText(course.joinCode ?? ''); setCopied(true); setTimeout(() => setCopied(false), 1500) }}>
              <Copy size={14} aria-hidden="true" />{t(copied ? 'Copied' : 'Copy')}
            </button>
          </div>

          <div className="session-status" aria-live="polite">
            <span>{open && session === open ? `${t('Check-in open')} · ${format.time(open.openedAt)}` : session ? `${t('Session closed')} · ${format.date(session.openedAt)}` : t('Ready for class')}</span>
            <strong>{attended} / {total} {t('checked in')}</strong>
          </div>
          {open && session === open && (
            <>
              <p className="b1id-hint">{t('Students check in at your camera. Check-ins after')} {LATE_AFTER_MINUTES} {t('minutes are marked late.')}</p>
              <button type="button" className="b1id-btn" aria-pressed={cameraOpen} onClick={() => setCameraOpen(value => !value)}>
                {cameraOpen ? <CameraOff size={16} aria-hidden="true" /> : <Camera size={16} aria-hidden="true" />}{t(cameraOpen ? 'Close camera' : 'Open camera')}
              </button>
              {cameraOpen && <CameraCheckin course={course} session={open} onChanged={() => void detail.reload()} onClose={() => setCameraOpen(false)} />}
            </>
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
              {filters.map(key => <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>{t(key === 'all' ? 'All' : statusLabels[key])}</button>)}
            </div>
          </div>

          <ul className="class-roster b1id-roster">
            {visible.map(student => {
              const record = session?.records[student.userId]
              return (
                <li key={student.userId}>
                  <span className="b1id-person">
                    <Avatar name={student.name} />
                    <span>
                      <strong>{student.name}<EnrolledBadges enrolled={[...(student.palm ? ['palm' as const] : []), ...(student.face ? ['face' as const] : [])]} real /></strong>
                      <small>{student.studentId ?? '—'}{record && <> · {format.time(record.at)} · <MethodTag method={record.method} /></>}{record?.edited && <> · <em>{t('edited')}</em></>}</small>
                    </span>
                  </span>
                  <span className="b1id-row-end">
                    <StatusPill status={statusOf(session, student.userId)} />
                    <button type="button" className="b1id-icon-btn" aria-label={`${t('Remove from class')} · ${student.name}`} title={t('Remove from class')}
                      onClick={() => { if (window.confirm(t('Remove this student from the class?'))) void act(() => b1id.removeStudent(course.id, student.userId)) }}>
                      <UserMinus size={16} aria-hidden="true" />
                    </button>
                    {session && (
                      <select aria-label={`${t('Change attendance')} · ${student.name}`} value={record?.status ?? (session.closedAt ? 'absent' : '')}
                        onChange={event => void act(() => b1id.setStatus(session.id, student.userId, (event.target.value || null) as Status | null))}>
                        {!session.closedAt && <option value="">{t('Waiting')}</option>}
                        {editable.map(key => <option key={key} value={key}>{t(statusLabels[key])}</option>)}
                      </select>
                    )}
                  </span>
                </li>
              )
            })}
            {!visible.length && <li className="roster-note">{course.students.length ? t('No students match this filter.') : t('No students have joined yet. Share the join code.')}</li>}
          </ul>
          {!session && <p className="b1id-hint">{t('Open check-in to start recording attendance for this class.')}</p>}
        </div>
      </section>

      <section className="b1id-card" aria-labelledby="history-title">
        <div className="b1id-card-head">
          <h2 id="history-title"><History size={18} aria-hidden="true" />{t('Session history')}</h2>
          <button type="button" className="b1id-btn is-outline" disabled={!session} onClick={() => session && exportCsv(course, session, format.time)}>
            <Download size={15} aria-hidden="true" />{t('Export session CSV')}
          </button>
        </div>
        {course.sessions.length ? (
          <ul className="b1id-history">
            {course.sessions.map(item => {
              const result = summarize(item, ids)
              const rate = result.total ? Math.round((result.attended / result.total) * 100) : 0
              const active = item.id === session?.id
              return (
                <li key={item.id} className={active ? 'is-active' : undefined}>
                  <span><strong>{format.date(item.openedAt)}</strong><small>{format.time(item.openedAt)}{item.closedAt ? ` – ${format.time(item.closedAt)}` : ` · ${t('Check-in open')}`}</small></span>
                  <span className="b1id-rate" aria-label={`${rate}%`}><span style={{ width: `${rate}%` }} /></span>
                  <span className="b1id-rate-text">{result.attended}/{result.total}</span>
                  <button type="button" className="b1id-link" aria-current={active || undefined} onClick={() => setParams({ course: course.id, session: item.id }, { replace: true })}>{t(active ? 'Viewing' : 'View')}</button>
                </li>
              )
            })}
          </ul>
        ) : <p className="roster-note">{t('No sessions yet.')}</p>}
        <p className="b1id-muted"><BarChart3 size={14} aria-hidden="true" /> {t('Attendance is stored per class session.')}</p>
      </section>
    </>
  )
}

function exportCsv(course: CourseDetail, session: CourseDetail['sessions'][number], time: (ms: number) => string) {
  const lines = [['student_id', 'name', 'status', 'method', 'time', 'edited'].join(',')]
  course.students.forEach(s => {
    const r = session.records[s.userId]
    lines.push([s.studentId ?? '', `"${s.name}"`, statusOf(session, s.userId), r?.method ?? '', r ? time(r.at) : '', r?.edited ? 'yes' : ''].join(','))
  })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' }))
  link.download = `${course.code}-${new Date(session.openedAt).toISOString().slice(0, 10)}.csv`
  link.click()
  URL.revokeObjectURL(link.href)
}
