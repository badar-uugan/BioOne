import { useMemo, useState } from 'react'
import { Clock, Search, Send, XCircle, CheckCircle2 } from 'lucide-react'
import { courses, findTeacher } from './data/mock'
import { sendRequest, useMyRequests, type RequestStatus } from './data/requests'
import { coursesOfStudent } from './data/store'
import { useB1attendLanguage as useLanguage } from './i18n'
import { Schedule } from './ui'

const errorText: Record<string, string> = {
  request_exists: 'You already sent a request for this class.',
  already_enrolled: 'You are already on this class roster.',
  other_university: 'This class belongs to another university.',
  not_a_student: 'Only students registered for B1Attend can request a class.',
  login_required: 'Your sign-in has expired. Log in again.',
  network: 'Cannot reach the BioOne backend.',
}
const statusText: Record<RequestStatus, string> = { pending: 'Pending', approved: 'Approved', rejected: 'Rejected' }
const statusIcon = { pending: Clock, approved: CheckCircle2, rejected: XCircle }

/** Student: browse this term's classes, search them and ask the teacher to be added. Only for real (backend) accounts. */
export function StudentRequests({ studentId, university }: { studentId: string; university?: string }) {
  const { t } = useLanguage()
  const { requests, refresh } = useMyRequests(true)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const mine = coursesOfStudent(studentId).map(course => course.id)
  const byCourse = useMemo(() => new Map(requests.map(item => [item.course_id, item])), [requests])
  const q = query.trim().toLowerCase()
  const visible = courses.filter(course => (!university || course.university === university) && (!q || `${course.code} ${course.title} ${findTeacher(course.teacherId)?.name ?? ''}`.toLowerCase().includes(q)))

  async function send(courseId: string) {
    setBusy(courseId); setMessage(null)
    const result = await sendRequest(courseId)
    setBusy('')
    if (result.ok) setMessage({ ok: true, text: 'Request sent to the teacher.' })
    else setMessage({ ok: false, text: errorText[result.code] ?? errorText.network })
    await refresh()
  }

  return (
    <section className="b1attend-card" aria-labelledby="req-title">
      <h2 id="req-title"><Send size={18} aria-hidden="true" />{t('Request a class')}</h2>
      <p className="b1attend-muted">{t('Open classes this term. Send a request and your teacher approves or rejects it.')}</p>
      <label className="b1attend-search">
        <Search size={16} aria-hidden="true" />
        <span className="sr-only">{t('Search classes')}</span>
        <input type="search" value={query} placeholder={t('Search by code, title or teacher')} onChange={event => setQuery(event.target.value)} />
      </label>
      {message && <p className={message.ok ? 'b1attend-ok' : 'b1attend-error'} role="status">{t(message.text)}</p>}
      <ul className="b1attend-class-cards b1attend-req-list">
        {visible.map(course => {
          const request = byCourse.get(course.id)
          const enrolled = mine.includes(course.id)
          const Icon = request ? statusIcon[request.status] : null
          // After a rejection the student may ask again; a pending or approved request blocks a duplicate.
          const canSend = !enrolled && (!request || request.status === 'rejected')
          return (
            <li key={course.id}>
              <div>
                <p className="course-code">{course.code}</p>
                <strong>{t(course.title)}</strong>
                <small><Schedule course={course} /> · {findTeacher(course.teacherId)?.name}</small>
              </div>
              <span className="b1attend-req-end">
                {enrolled
                  ? <span className="b1attend-pill is-present">{t('On the roster')}</span>
                  : request && Icon && <span className={`b1attend-pill is-req-${request.status}`}><Icon size={13} aria-hidden="true" />{t(statusText[request.status])}</span>}
                {canSend && (
                  <button type="button" className="b1attend-btn is-small" disabled={busy === course.id} onClick={() => void send(course.id)}>
                    <Send size={14} aria-hidden="true" />{t(request?.status === 'rejected' ? 'Request again' : 'Send request')}
                  </button>
                )}
              </span>
            </li>
          )
        })}
        {!visible.length && <li className="roster-note">{t('No classes match your search.')}</li>}
      </ul>
    </section>
  )
}
