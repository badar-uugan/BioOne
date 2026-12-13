import { useEffect, useState } from 'react'
import { ArrowRight, CheckCircle2, Clock, LogOut, Play, Stethoscope, Users } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { BackLink } from '../../../shared/BackLink'
import { ProductName } from '../../../shared/ProductName'
import { usePerson } from '../../b1pass/data/person'
import { call, useApi, type Appointment } from '../data/api'
import { setTheme, useCareTheme } from '../data/theme'
import { explain, useWhen } from '../format'
import { useCareLanguage } from '../i18n'
import { Empty, GlassCard, Status, Working } from '../ui'
import '../../b1pay/wallet/wallet.css'
import '../../../shared/product-pages.css'
import '../care.css'

type DoctorCard = { id: string; name: string; specialtyEn: string; specialtyMn: string; room: string; today: number; waiting: number }
type Dashboard = {
  doctor: { id: string; name: string; specialtyEn: string; specialtyMn: string; room: string }
  appointments: Appointment[]
  activity: { id: number; at: number; method: string; decision: string; reason: string | null; patient: string | null }[]
  now: number
}

/** /b1care/demo-doctor: pick one of three fictional doctors; /b1care/demo-doctor/:id opens that doctor's day.
    A demo picker only: any signed-in account may open it, and it shows only the patients who booked with that doctor. */
export function DoctorDemo() {
  const { tx } = useCareLanguage()
  const theme = useCareTheme()
  const { id } = useParams()
  const navigate = useNavigate()
  const person = usePerson()
  const doctors = useApi<{ doctors: DoctorCard[] }>(id ? null : '/api/b1care/doctors', 4000)
  useEffect(() => { document.title = `${tx('Doctor demo', 'Эмчийн demo')} | B1Care | BioOne` }, [tx])
  useEffect(() => { window.scrollTo(0, 0) }, [id])
  return (
    <div className="pw bc bc-organizer" data-theme={theme}>
      <header className="pw-top bc-t-top">
        <BackLink fallback="/b1care" fixed><ProductName name="B1Care" /></BackLink>
        <div className="pw-top-end">
          <button type="button" className="pw-chip" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? tx('Light', 'Гэрэл') : tx('Dark', 'Харанхуй')}</button>
          {id && <button type="button" className="pw-chip" onClick={() => navigate('/b1care/demo-doctor')}><LogOut size={16} aria-hidden="true" /><span>{tx('End demo', 'Demo дуусгах')}</span></button>}
        </div>
      </header>
      <main className="pw-page bc-t-page">
        {!person ? (
          <GlassCard className="pw-card"><Empty icon={Stethoscope} title={tx('Sign in to open the doctor demo', 'Эмчийн demo нээхийн тулд нэвтэрнэ үү')}
            text={tx('The demo shows the live queue of the clinic, so it needs a BioOne account.', 'Demo нь эмнэлгийн бодит дарааллыг харуулдаг тул BioOne бүртгэл шаардана.')}
            action={<Link className="bc-btn is-small" to="/login?next=/b1care/dashboard">{tx('Sign in', 'Нэвтрэх')}</Link>} /></GlassCard>
        ) : id ? <DoctorDashboard doctorId={id} /> : (
          <>
            <div className="bc-t-intro"><p className="bc-kicker">{tx('Doctor demo', 'Эмчийн demo')}</p><h1>{tx('Choose a doctor', 'Эмч сонгох')}</h1>
              <p className="bc-lead">{tx('Three fictional doctors at BioOne Medical Center. When a patient checks in at the demo clinic, the queue here updates by itself.', 'BioOne Medical Center-ийн гурван зохиомол эмч. Өвчтөн demo эмнэлэгт бүртгүүлэхэд дараалал автоматаар шинэчлэгдэнэ.')}</p></div>
            {doctors.state === 'loading' && <Working text={tx('Loading…', 'Ачаалж байна…')} />}
            {doctors.state === 'error' && <p className="pw-error" role="alert">{explain(doctors.error, tx)}</p>}
            {doctors.state === 'ready' && (
              <ul className="bc-picks">{doctors.data.doctors.map(d => (
                <li key={d.id}><Link to={`/b1care/demo-doctor/${d.id}`}>
                  <GlassCard className="pw-card bc-doctor" interactive>
                    <span className="bc-avatar" aria-hidden="true">{d.name.replace('Dr. ', '').split(' ').map(w => w[0]).join('')}</span>
                    <span className="bc-doctor-body"><strong>{d.name}</strong><small>{tx(d.specialtyEn, d.specialtyMn)}</small>
                      <span className="bc-doctor-stats"><span><Users size={14} aria-hidden="true" />{d.today} {tx("today's appointments", 'өнөөдрийн цаг')}</span><span><Clock size={14} aria-hidden="true" />{d.waiting} {tx('waiting', 'хүлээж буй')}</span></span></span>
                    <span className="bc-btn is-small">{tx('Open dashboard', 'Dashboard нээх')}<ArrowRight size={14} aria-hidden="true" /></span>
                  </GlassCard></Link></li>))}</ul>
            )}
          </>
        )}
      </main>
    </div>
  )
}

function DoctorDashboard({ doctorId }: { doctorId: string }) {
  const { tx } = useCareLanguage()
  const when = useWhen()
  const navigate = useNavigate()
  const board = useApi<Dashboard>(`/api/b1care/doctor/${doctorId}/dashboard`, 3000)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [clock, setClock] = useState(() => Date.now())
  useEffect(() => { const t = setInterval(() => setClock(Date.now()), 15_000); return () => clearInterval(t) }, [])
  if (board.state === 'loading') return <Working text={tx('Loading…', 'Ачаалж байна…')} />
  if (board.state !== 'ready') return <GlassCard className="pw-card"><Empty title={board.state === 'signed_out' ? tx('Sign in first', 'Эхлээд нэвтэрнэ үү') : tx('Doctor not found', 'Эмч олдсонгүй')} /></GlassCard>
  const { doctor, appointments, activity } = board.data
  const count = (...s: string[]) => appointments.filter(a => s.includes(a.status)).length
  const waiting = appointments.filter(a => ['checked_in', 'waiting'].includes(a.status)).sort((a, b) => (a.checkedInAt ?? 0) - (b.checkedInAt ?? 0))
  const inRoom = appointments.filter(a => a.status === 'in_consultation')
  const tiles: [string, string, number][] = [
    ["Today's appointments", 'Өнөөдрийн цаг', appointments.filter(a => a.status !== 'cancelled').length], ['Checked in', 'Бүртгүүлсэн', count('checked_in', 'waiting') + count('in_consultation', 'completed')],
    ['Waiting', 'Хүлээж буй', waiting.length], ['In consultation', 'Үзлэгт', inRoom.length], ['Completed', 'Дууссан', count('completed')],
  ]
  const minutes = (a: Appointment) => Math.max(0, Math.round((clock - (a.checkedInAt ?? clock)) / 60000))
  const start = async (a: Appointment) => {
    setBusy(a.id); setError('')
    const result = await call(`/api/b1care/doctor/${doctorId}/appointments/${a.id}/start`, { method: 'POST' })
    setBusy('')
    if (!result.ok) return setError(explain(result.error, tx))
    navigate(`/b1care/demo-doctor/${doctorId}/${a.id}`)
  }
  return (
    <div className="pw-stack">
      <div className="bc-t-intro"><p className="bc-kicker">{tx('Doctor demo', 'Эмчийн demo')} · {tx('Room', 'Өрөө')} {doctor.room}</p><h1>{doctor.name}</h1><p className="bc-lead">{tx(doctor.specialtyEn, doctor.specialtyMn)}</p></div>
      <div className="bc-stats">{tiles.map(([en, mn, value]) => <GlassCard key={en} className="pw-card bc-stat"><span>{tx(en, mn)}</span><strong>{value}</strong></GlassCard>)}</div>
      {error && <p className="pw-error" role="alert">{error}</p>}

      <GlassCard className="pw-card" aria-labelledby="queue-title">
        <div className="pw-card-head"><h2 id="queue-title">{tx('Patient queue', 'Өвчтөний дараалал')}</h2><span className="bc-live"><i aria-hidden="true" />{tx('Live', 'Шууд')}</span></div>
        {!waiting.length && !inRoom.length && <Empty icon={Users} title={tx('Nobody is waiting', 'Хүлээж буй өвчтөн алга')} text={tx('Patients appear here the moment they check in at the demo clinic.', 'Өвчтөн demo эмнэлэгт бүртгүүлмэгц энд гарч ирнэ.')} />}
        <ul className="bc-list">
          {inRoom.map(a => (
            <li key={a.id} className="bc-row is-active">
              <span className="bc-row-main"><strong>{a.patient}</strong><small>{when.time(a.startsAt)} · {tx(a.typeEn, a.typeMn)}</small></span>
              <Status status={a.status} /><Link className="bc-btn is-small" to={`/b1care/demo-doctor/${doctorId}/${a.id}`}>{tx('Continue', 'Үргэлжлүүлэх')}</Link>
            </li>))}
          {waiting.map(a => (
            <li key={a.id} className="bc-row">
              <span className="bc-queue-no" aria-label={tx('Queue number', 'Дугаар')}>{a.queueNo ?? '–'}</span>
              <span className="bc-row-main"><strong>{a.patient}</strong>
                <small>{when.time(a.startsAt)} · {tx(a.typeEn, a.typeMn)} · {tx('checked in', 'бүртгүүлсэн')} {a.checkedInAt ? when.time(a.checkedInAt) : ''} · {tx('waiting', 'хүлээсэн')} {minutes(a)} {tx('min', 'мин')}</small></span>
              <Status status={a.status} />
              <button type="button" className="bc-btn is-small" disabled={busy === a.id || inRoom.length > 0} onClick={() => void start(a)}><Play size={14} aria-hidden="true" />{tx('Start consultation', 'Үзлэг эхлүүлэх')}</button>
            </li>))}
        </ul>
      </GlassCard>

      <div className="bc-two">
        <GlassCard className="pw-card" aria-labelledby="sched-title">
          <div className="pw-card-head"><h2 id="sched-title">{tx('Daily schedule', 'Өдрийн хуваарь')}</h2></div>
          {!appointments.length && <Empty title={tx('No bookings today', 'Өнөөдөр захиалга алга')} />}
          <ul className="bc-list">{appointments.map(a => (
            <li key={a.id} className="bc-row"><span className="bc-appt-time"><strong>{when.time(a.startsAt)}</strong></span>
              <span className="bc-row-main"><strong>{a.patient}</strong><small>{tx(a.typeEn, a.typeMn)}</small></span><Status status={a.status} /></li>))}</ul>
        </GlassCard>
        <GlassCard className="pw-card" aria-labelledby="act-title">
          <div className="pw-card-head"><h2 id="act-title">{tx('Recent activity', 'Сүүлийн үйлдэл')}</h2></div>
          {!activity.length && <Empty icon={CheckCircle2} title={tx('No check-ins yet today', 'Өнөөдөр бүртгэл алга')} />}
          <ul className="bc-feed">{activity.map(a => (
            <li key={a.id}><span className={`bc-dot ${a.decision === 'granted' ? 'is-ok' : 'is-bad'}`} aria-hidden="true" />
              <span><strong>{a.patient ?? tx('Unknown', 'Танигдаагүй')}</strong><small>{when.time(a.at)} · {a.decision === 'granted' ? tx('Checked in', 'Бүртгүүлсэн') : tx('Not checked in', 'Бүртгэгдээгүй')} · {a.method}</small></span></li>))}</ul>
        </GlassCard>
      </div>
      <p className="pw-fine">{tx('Fictional demo doctor and patients. Demo role switching grants nothing outside this page.', 'Зохиомол эмч, өвчтөн. Demo дүр сонголт энэ хуудсаас гадуур эрх олгохгүй.')}</p>
    </div>
  )
}
