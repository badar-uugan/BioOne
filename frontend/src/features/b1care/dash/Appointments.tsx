import { useState } from 'react'
import { CalendarPlus } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { call, useApi, type Appointment } from '../data/api'
import { explain, useWhen } from '../format'
import { useCareLanguage } from '../i18n'
import { Empty, GlassCard, Status, Working } from '../ui'

/** /b1care/appointments: every booking, newest first, with the status the clinic has set. Updates while the page is open. */
export function Appointments() {
  const { tx } = useCareLanguage()
  const when = useWhen()
  const location = useLocation()
  const booked = (location.state as { booked?: string } | null)?.booked
  const list = useApi<{ appointments: Appointment[] }>('/api/b1care/appointments', 5000)
  const [error, setError] = useState('')
  const cancel = async (id: string) => {
    const result = await call(`/api/b1care/appointments/${id}/cancel`, { method: 'POST' })
    if (!result.ok) setError(explain(result.error === 'cannot_cancel' ? 'cannot_cancel' : result.error, tx))
    else if (list.state === 'ready') list.reload()
  }
  const items = list.state === 'ready' ? list.data.appointments : []
  const upcoming = items.filter(a => ['scheduled', 'checked_in', 'waiting', 'in_consultation'].includes(a.status)).sort((a, b) => a.startsAt - b.startsAt)
  const past = items.filter(a => !upcoming.includes(a))
  const row = (a: Appointment, canCancel: boolean) => (
    <li key={a.id} className={`bc-appt${booked === a.id ? ' is-new' : ''}`}>
      <span className="bc-appt-time"><strong>{when.time(a.startsAt)}</strong><small>{when.short(a.startsAt)}</small></span>
      <span className="bc-row-main"><strong>{a.doctorName}</strong><small>{tx(a.specialtyEn, a.specialtyMn)} · {tx(a.typeEn, a.typeMn)} · {tx('Room', 'Өрөө')} {a.room}</small></span>
      <Status status={a.status} />
      {a.recordId && <Link className="bc-link" to={`/b1care/records/${a.recordId}`}>{tx('Record', 'Түүх')}</Link>}
      {canCancel && a.status === 'scheduled' && <button type="button" className="bc-link" onClick={() => void cancel(a.id)}>{tx('Cancel', 'Цуцлах')}</button>}
    </li>
  )
  return (
    <div className="bc-home">
      <div className="bc-hello"><div><p>{tx('Appointments', 'Цаг захиалга')}</p><h1>{tx('Your visits', 'Таны үзлэгүүд')}</h1></div>
        <Link className="bc-btn" to="/b1care/book"><CalendarPlus size={16} aria-hidden="true" />{tx('Book a visit', 'Цаг захиалах')}</Link></div>
      {booked && <p className="bc-notice" role="status">{tx('Booked. It is now in your list.', 'Захиалагдлаа. Жагсаалтад нэмэгдлээ.')}</p>}
      {error && <p className="pw-error" role="alert">{error}</p>}
      {list.state === 'loading' && <Working text={tx('Loading…', 'Ачаалж байна…')} />}
      {list.state === 'error' && <p className="pw-error" role="alert">{explain(list.error, tx)}</p>}
      {list.state === 'ready' && !items.length && <GlassCard className="pw-card"><Empty title={tx('No appointments yet', 'Цаг захиалга алга')} text={tx('Pick a doctor and a time.', 'Эмч, цагаа сонгоно уу.')} action={<Link className="bc-btn is-small" to="/b1care/book">{tx('Book a visit', 'Цаг захиалах')}</Link>} /></GlassCard>}
      {upcoming.length > 0 && <GlassCard className="pw-card bc-block" aria-labelledby="up-title"><div className="pw-card-head"><h2 id="up-title">{tx('Upcoming', 'Ирэх')}</h2></div><ul className="bc-list">{upcoming.map(a => row(a, true))}</ul></GlassCard>}
      {past.length > 0 && <GlassCard className="pw-card bc-block" aria-labelledby="past-title"><div className="pw-card-head"><h2 id="past-title">{tx('Past', 'Өмнөх')}</h2></div><ul className="bc-list">{past.map(a => row(a, false))}</ul></GlassCard>}
    </div>
  )
}
