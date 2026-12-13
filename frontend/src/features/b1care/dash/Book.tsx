import { useMemo, useState } from 'react'
import { Check, ChevronLeft, ScanFace } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { call, useApi, useCatalogue, type Appointment, type Doctor, type Me, type Slot, type VisitType } from '../data/api'
import { explain, useWhen } from '../format'
import { useCareLanguage } from '../i18n'
import { Empty, GlassCard, Working } from '../ui'

type Step = 'clinic' | 'type' | 'doctor' | 'day' | 'time' | 'confirm'
const ORDER: Step[] = ['clinic', 'type', 'doctor', 'day', 'time', 'confirm']
const TITLE: Record<Step, [string, string]> = {
  clinic: ['Choose a clinic', 'Эмнэлэг сонгох'], type: ['Choose a visit type', 'Үзлэгийн төрөл сонгох'], doctor: ['Choose a doctor', 'Эмч сонгох'],
  day: ['Choose a day', 'Өдөр сонгох'], time: ['Choose a time', 'Цаг сонгох'], confirm: ['Confirm your booking', 'Захиалгаа баталгаажуулах'],
}

/** /b1care/book: clinic, visit type, doctor, day, time, confirm. Free days and times come from the server; the database refuses a taken slot. */
export function Book() {
  const { tx } = useCareLanguage()
  const when = useWhen()
  const navigate = useNavigate()
  const catalogue = useCatalogue()
  const me = useApi<Me>('/api/b1care/me')
  const [step, setStep] = useState<Step>('clinic')
  const [clinicId, setClinicId] = useState<string | null>(null)
  const [type, setType] = useState<VisitType | null>(null)
  const [doctor, setDoctor] = useState<Doctor | null>(null)
  const [day, setDay] = useState<string | null>(null)
  const [slot, setSlot] = useState<Slot | null>(null)
  const [complaint, setComplaint] = useState('')
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const availability = useApi<{ days: { day: string; free: number }[] }>(doctor && step === 'day' ? `/api/b1care/availability?doctor_id=${doctor.id}` : null)
  const slots = useApi<{ slots: Slot[] }>(doctor && day && (step === 'time' || step === 'confirm') ? `/api/b1care/slots?doctor_id=${doctor.id}&day=${day}` : null)

  const back = () => { setError(''); const i = ORDER.indexOf(step); if (i > 0) setStep(ORDER[i - 1]) }
  const index = ORDER.indexOf(step)
  const already = me.state === 'ready' && me.data.profile.checkinConsent

  const submit = async () => {
    if (!doctor || !type || !slot) return
    setBusy(true); setError('')
    const result = await call<{ appointment: Appointment }>('/api/b1care/appointments', { method: 'POST', body: { doctor_id: doctor.id, type_id: type.id, starts_at: slot.startsAt, complaint, consent: consent || already } })
    setBusy(false)
    if (!result.ok) {
      if (result.error === 'slot_taken') { setSlot(null); setStep('time') }
      return setError(explain(result.error, tx))
    }
    navigate('/b1care/appointments', { state: { booked: result.data.appointment.id } })
  }

  const doctors = useMemo(() => (catalogue.state === 'ready' && type ? catalogue.data.doctors.filter(d => d.clinicId === clinicId && type.doctorIds.includes(d.id)) : []), [catalogue, type, clinicId])

  if (catalogue.state === 'loading') return <Working text={tx('Loading…', 'Ачаалж байна…')} />
  if (catalogue.state !== 'ready') return <Empty title={tx('Cannot load the clinic list', 'Эмнэлгийн жагсаалтыг ачаалж чадсангүй')} />
  const data = catalogue.data
  return (
    <div className="bc-book">
      <div className="bc-t-intro"><p className="bc-kicker">{tx('Book a visit', 'Цаг захиалах')}</p><h1>{tx(...TITLE[step])}</h1></div>
      <ol className="bc-steps" aria-label={tx('Steps', 'Алхмууд')}>
        {ORDER.map((s, i) => <li key={s} className={i < index ? 'is-done' : i === index ? 'is-now' : ''} aria-current={i === index ? 'step' : undefined}><span>{i < index ? <Check size={14} aria-hidden="true" /> : i + 1}</span><small>{tx(...TITLE[s])}</small></li>)}
      </ol>
      <GlassCard className="pw-card bc-block">
        {step === 'clinic' && (
          <div className="bc-choices">{data.clinics.map(c => (
            <button key={c.id} type="button" className="bc-choice" onClick={() => { setClinicId(c.id); setType(null); setDoctor(null); setStep('type') }}>
              <strong>{c.name}</strong><small>{tx('Fictional demo clinic', 'Зохиомол demo эмнэлэг')}</small></button>))}</div>
        )}
        {step === 'type' && (
          <div className="bc-choices">{data.visitTypes.map(item => (
            <button key={item.id} type="button" className="bc-choice" onClick={() => { setType(item); setDoctor(null); setStep('doctor') }}>
              <strong>{tx(item.nameEn, item.nameMn)}</strong><small>{item.minutes} {tx('min', 'мин')}</small></button>))}</div>
        )}
        {step === 'doctor' && (
          <div className="bc-choices">{doctors.map(d => (
            <button key={d.id} type="button" className="bc-choice" onClick={() => { setDoctor(d); setDay(null); setSlot(null); setStep('day') }}>
              <strong>{d.name}</strong><small>{tx(d.specialtyEn, d.specialtyMn)} · {tx('Room', 'Өрөө')} {d.room}</small></button>))}
            {!doctors.length && <Empty title={tx('No doctor offers this visit', 'Энэ үзлэгийг хийх эмч алга')} />}</div>
        )}
        {step === 'day' && (
          availability.state === 'ready' ? (
            <div className="bc-days">{availability.data.days.map(d => {
              const ms = Date.parse(`${d.day}T12:00:00+08:00`)
              return (
                <button key={d.day} type="button" className="bc-day" disabled={!d.free} onClick={() => { setDay(d.day); setSlot(null); setStep('time') }}>
                  <small>{when.date(ms).split(',')[0]}</small><strong>{when.short(ms)}</strong>
                  <em>{d.free ? `${d.free} ${tx('free', 'сул')}` : tx('No times', 'Цаггүй')}</em></button>)
            })}</div>
          ) : <Working text={tx('Loading days…', 'Өдрүүдийг ачаалж байна…')} />
        )}
        {step === 'time' && (
          slots.state === 'ready' ? (
            <div className="bc-times">{slots.data.slots.map(s => (
              <button key={s.startsAt} type="button" className="bc-chip" disabled={!s.free} aria-pressed={slot?.startsAt === s.startsAt}
                onClick={() => { setSlot(s); setStep('confirm') }}>{when.time(s.startsAt)}</button>))}
              {!slots.data.slots.length && <Empty title={tx('The doctor does not work that day', 'Эмч тэр өдөр ажиллахгүй')} />}</div>
          ) : <Working text={tx('Loading times…', 'Цагуудыг ачаалж байна…')} />
        )}
        {step === 'confirm' && type && doctor && slot && (
          <form className="bc-form" onSubmit={event => { event.preventDefault(); void submit() }}>
            <dl className="bc-facts is-wide is-full">
              <div><dt>{tx('Clinic', 'Эмнэлэг')}</dt><dd>{data.clinics.find(c => c.id === clinicId)?.name}</dd></div>
              <div><dt>{tx('Visit', 'Үзлэг')}</dt><dd>{tx(type.nameEn, type.nameMn)}</dd></div>
              <div><dt>{tx('Doctor', 'Эмч')}</dt><dd>{doctor.name} · {tx(doctor.specialtyEn, doctor.specialtyMn)}</dd></div>
              <div><dt>{tx('When', 'Хэзээ')}</dt><dd>{when.both(slot.startsAt)}</dd></div>
              <div><dt>{tx('Room', 'Өрөө')}</dt><dd>{doctor.room}</dd></div>
            </dl>
            <label className="is-wide">{tx('Reason for the visit (optional)', 'Үзүүлэх шалтгаан (заавал биш)')}<input value={complaint} maxLength={500} onChange={event => setComplaint(event.target.value)} /></label>
            {!already && (
              <label className="is-wide bc-check"><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} />
                <span><ScanFace size={15} aria-hidden="true" /> {tx('I agree to check in at the clinic kiosk with my palm and face (optional). Otherwise reception checks me in.', 'Эмнэлгийн киоскт алга, нүүрээрээ бүртгүүлэхийг зөвшөөрч байна (заавал биш). Үгүй бол ресепшн бүртгэнэ.')}</span></label>
            )}
            {error && <p className="pw-error is-wide" role="alert">{error}</p>}
            <div className="bc-actions is-wide"><button className="bc-btn" type="submit" disabled={busy}>{busy ? tx('Booking…', 'Захиалж байна…') : tx('Confirm booking', 'Захиалах')}</button></div>
          </form>
        )}
        {error && step !== 'confirm' && <p className="pw-error" role="alert">{error}</p>}
      </GlassCard>
      <div className="bc-actions">
        {index > 0 && <button type="button" className="bc-btn is-ghost" onClick={back}><ChevronLeft size={16} aria-hidden="true" />{tx('Back', 'Буцах')}</button>}
        <Link className="bc-btn is-ghost" to="/b1care/appointments">{tx('Cancel', 'Болих')}</Link>
      </div>
      <p className="pw-fine">{tx('Demo clinic and doctors are fictional. Times are Ulaanbaatar time.', 'Эмнэлэг, эмч нар зохиомол. Цаг нь Улаанбаатарын цагаар.')}</p>
    </div>
  )
}
