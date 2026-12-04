import { useState } from 'react'
import { FileText, Send } from 'lucide-react'
import type { Course } from './data/mock'
import { dayKey, requestExcuse, useExcuses } from './data/store'
import { useFormat } from './format'
import { useB1attendLanguage as useLanguage } from './i18n'

/** Student asks the teacher to excuse an absence (sick, family, competition…). */
export function StudentExcuse({ studentId, courses }: { studentId: string; courses: Course[] }) {
  const { t } = useLanguage()
  const format = useFormat()
  const excuses = useExcuses()
  const [courseId, setCourseId] = useState(courses[0]?.id ?? '')
  const [date, setDate] = useState(() => dayKey(Date.now()))
  const [reason, setReason] = useState('')
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null)
  const mine = excuses.filter(item => item.studentId === studentId).sort((a, b) => b.createdAt - a.createdAt).slice(0, 6)

  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (reason.trim().length < 5) return setMessage({ text: 'Write a short reason (at least 5 characters).', ok: false })
    const ok = requestExcuse({ studentId, courseId, date, reason: reason.trim() })
    setMessage(ok ? { text: 'Request sent to your teacher.', ok: true } : { text: 'You already sent a request for this class and date.', ok: false })
    if (ok) setReason('')
  }

  return (
    <section className="b1attend-card" aria-labelledby="excuse-title">
      <h2 id="excuse-title"><FileText size={18} aria-hidden="true" />{t('Request an excused absence')}</h2>
      <form className="b1attend-excuse" onSubmit={submit}>
        <label className="b1attend-field">{t('Class')}
          <select value={courseId} onChange={event => setCourseId(event.target.value)}>
            {courses.map(course => <option key={course.id} value={course.id}>{course.code} · {t(course.title)}</option>)}
          </select>
        </label>
        <label className="b1attend-field">{t('Date')}
          <input type="date" value={date} onChange={event => setDate(event.target.value)} required />
        </label>
        <label className="b1attend-field b1attend-excuse-reason">{t('Reason')}
          <input value={reason} maxLength={200} placeholder={t('e.g. Sick, doctor note attached in class')} onChange={event => { setReason(event.target.value); setMessage(null) }} />
        </label>
        <button className="b1attend-btn"><Send size={15} aria-hidden="true" />{t('Send request')}</button>
      </form>
      {message && <p className={message.ok ? 'b1attend-ok' : 'b1attend-error'} role="status">{t(message.text)}</p>}
      {mine.length > 0 && (
        <ul className="b1attend-requests is-student">
          {mine.map(item => (
            <li key={item.id} className={`is-${item.status}`}>
              <span><strong>{courses.find(course => course.id === item.courseId)?.code}</strong><small>{format.date(new Date(`${item.date}T12:00:00`).getTime())}</small><q>{item.reason}</q></span>
              <span className={`b1attend-request-state is-${item.status}`}>{t(item.status === 'pending' ? 'Waiting for teacher' : item.status === 'approved' ? 'Approved' : 'Rejected')}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
