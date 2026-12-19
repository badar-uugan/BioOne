import { useState } from 'react'
import { CalendarPlus, FileText, HeartPulse, Pill, ScanFace, Stethoscope } from 'lucide-react'
import { Link, useOutletContext } from 'react-router-dom'
import { call, useApi, type Appointment, type MedicalRecord, type Me, type Profile } from '../data/api'
import { explain, useWhen } from '../format'
import { useCareLanguage } from '../i18n'
import { Empty, GlassCard, Status, Working } from '../ui'
import type { CareContext } from './CareShell'

const BLOOD = ['A+', 'A−', 'B+', 'B−', 'AB+', 'AB−', 'O+', 'O−']

/** /b1care/dashboard: greeting, next visit, recent records, optional health profile, quick actions. */
export function Home() {
  const { tx } = useCareLanguage()
  const when = useWhen()
  const { person } = useOutletContext<CareContext>()
  const me = useApi<Me>('/api/b1care/me')
  const appointments = useApi<{ appointments: Appointment[] }>('/api/b1care/appointments', 5000)
  const records = useApi<{ records: MedicalRecord[] }>('/api/b1care/records')
  const live = appointments.state === 'ready' ? appointments.data.appointments : []
  const next = [...live].filter(a => ['scheduled', 'checked_in', 'waiting', 'in_consultation'].includes(a.status)).sort((a, b) => a.startsAt - b.startsAt)[0]
  const recent = records.state === 'ready' ? records.data.records.slice(0, 3) : []
  const quick = [
    { to: '/b1care/book', icon: CalendarPlus, en: 'Book a visit', mn: 'Цаг захиалах' },
    { to: '/b1care/records', icon: FileText, en: 'Visit history', mn: 'Үзлэгийн түүх' },
    { to: '/b1care/prescriptions', icon: Pill, en: 'Prescriptions', mn: 'Эмийн жор' },
    { to: '/b1care/demo-clinic', icon: Stethoscope, en: 'Clinic info', mn: 'Эмнэлгийн мэдээлэл' },
  ]
  return (
    <div className="bc-home">
      <div className="bc-hello">
        <div><p>{tx('Welcome back', 'Тавтай морил')}</p><h1>{person.name}</h1></div>
        <span className="bc-demo">{tx('Demo · fictional clinic', 'Demo · зохиомол эмнэлэг')}</span>
      </div>

      <nav className="bc-quick" aria-label={tx('Quick actions', 'Түргэн үйлдэл')}>
        {quick.map(({ to, icon: Icon, en, mn }) => (
          <Link key={to} to={to}><GlassCard className="pw-qi" interactive><Icon size={22} strokeWidth={1.6} aria-hidden="true" /></GlassCard>{tx(en, mn)}</Link>
        ))}
      </nav>

      <div className="bc-two">
        <GlassCard className="pw-card bc-block" aria-labelledby="next-title">
          <div className="pw-card-head"><h2 id="next-title">{tx('Upcoming appointment', 'Ойрын цаг захиалга')}</h2><Link className="bc-link" to="/b1care/appointments">{tx('All', 'Бүгд')}</Link></div>
          {appointments.state === 'loading' && <Working text={tx('Loading…', 'Ачаалж байна…')} />}
          {appointments.state === 'error' && <p className="pw-error" role="alert">{explain(appointments.error, tx)}</p>}
          {appointments.state === 'ready' && !next && <Empty title={tx('No upcoming visit', 'Ирэх үзлэг алга')} text={tx('Book a time with a doctor.', 'Эмчээс цаг захиална уу.')} action={<Link className="bc-btn is-small" to="/b1care/book">{tx('Book a visit', 'Цаг захиалах')}</Link>} />}
          {next && (
            <div className="bc-next">
              <span className="bc-next-top"><strong>{when.both(next.startsAt)}</strong><Status status={next.status} /></span>
              <dl className="bc-facts">
                <div><dt>{tx('Doctor', 'Эмч')}</dt><dd>{next.doctorName}</dd></div>
                <div><dt>{tx('Specialty', 'Мэргэжил')}</dt><dd>{tx(next.specialtyEn, next.specialtyMn)}</dd></div>
                <div><dt>{tx('Visit', 'Үзлэг')}</dt><dd>{tx(next.typeEn, next.typeMn)}</dd></div>
                <div><dt>{tx('Room', 'Өрөө')}</dt><dd>{next.room}</dd></div>
                {next.queueNo && <div><dt>{tx('Queue number', 'Дугаар')}</dt><dd>{next.queueNo}</dd></div>}
              </dl>
              {next.status === 'scheduled' && <p className="bc-hint"><ScanFace size={16} aria-hidden="true" />{tx('On the day, check in at the clinic kiosk with your palm and face.', 'Өдөр нь эмнэлгийн киоскт алга, нүүрээрээ бүртгүүлнэ.')}</p>}
            </div>
          )}
        </GlassCard>

        <GlassCard className="pw-card bc-block" aria-labelledby="rec-title">
          <div className="pw-card-head"><h2 id="rec-title">{tx('Recent records', 'Сүүлийн үзлэгүүд')}</h2><Link className="bc-link" to="/b1care/records">{tx('All', 'Бүгд')}</Link></div>
          {records.state === 'loading' && <Working text={tx('Loading…', 'Ачаалж байна…')} />}
          {records.state === 'ready' && !recent.length && <Empty icon={FileText} title={tx('No records yet', 'Үзлэгийн түүх алга')} text={tx('A record appears here after a doctor finishes your visit.', 'Эмч үзлэгийг дуусгасны дараа энд харагдана.')} />}
          <ul className="bc-list">
            {recent.map(r => (
              <li key={r.id}><Link className="bc-row" to={`/b1care/records/${r.id}`}>
                <span className="bc-row-main"><strong>{r.diagnosis}</strong><small>{when.date(r.visitAt)} · {r.doctor}</small></span>
              </Link></li>
            ))}
          </ul>
        </GlassCard>
      </div>

      {me.state === 'ready' && <HealthProfile me={me.data} onSaved={me.reload} />}
      <p className="pw-fine">{tx('Fictional demo clinic. Nothing here is medical advice.', 'Зохиомол demo эмнэлэг. Энд байгаа зүйл эмнэлгийн зөвлөгөө биш.')}</p>
    </div>
  )
}

function HealthProfile({ me, onSaved }: { me: Me; onSaved: () => void }) {
  const { tx } = useCareLanguage()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<Profile>(me.profile)
  const [error, setError] = useState('')
  const p = me.profile
  const biometrics = me.biometrics
  const save = async () => {
    const result = await call<{ profile: Profile }>('/api/b1care/profile', { method: 'PUT', body: {
      blood_type: draft.bloodType ?? '', allergies: draft.allergies ?? '', emergency_name: draft.emergencyName ?? '', emergency_phone: draft.emergencyPhone ?? '', checkin_consent: draft.checkinConsent } })
    if (!result.ok) return setError(explain(result.error, tx))
    setError(''); setEditing(false); onSaved()
  }
  const dash = tx('Not added', 'Нэмээгүй')
  return (
    <GlassCard className="pw-card bc-block" aria-labelledby="hp-title">
      <div className="pw-card-head"><h2 id="hp-title"><HeartPulse size={18} aria-hidden="true" /> {tx('Health profile', 'Эрүүл мэндийн профайл')}</h2>
        {!editing && <button type="button" className="bc-link" onClick={() => { setDraft(p); setEditing(true) }}>{tx('Edit', 'Засах')}</button>}</div>
      {!editing ? (
        <dl className="bc-facts is-wide">
          <div><dt>{tx('Blood type', 'Цусны бүлэг')}</dt><dd>{p.bloodType ?? dash}</dd></div>
          <div><dt>{tx('Allergies', 'Харшил')}</dt><dd>{p.allergies ?? dash}</dd></div>
          <div><dt>{tx('Emergency contact', 'Яаралтай холбоо барих')}</dt><dd>{p.emergencyName ? `${p.emergencyName}${p.emergencyPhone ? ` · ${p.emergencyPhone}` : ''}` : dash}</dd></div>
          <div><dt>{tx('Kiosk check-in', 'Киоскоор бүртгүүлэх')}</dt><dd>{p.checkinConsent ? tx('Allowed', 'Зөвшөөрсөн') : tx('Not allowed', 'Зөвшөөрөөгүй')}</dd></div>
        </dl>
      ) : (
        <form className="bc-form" onSubmit={event => { event.preventDefault(); void save() }}>
          <label>{tx('Blood type', 'Цусны бүлэг')}
            <select value={draft.bloodType ?? ''} onChange={event => setDraft({ ...draft, bloodType: event.target.value || null })}>
              <option value="">{tx('Not added', 'Нэмээгүй')}</option>{BLOOD.map(b => <option key={b} value={b}>{b}</option>)}
            </select></label>
          <label>{tx('Allergies', 'Харшил')}<input value={draft.allergies ?? ''} maxLength={300} onChange={event => setDraft({ ...draft, allergies: event.target.value })} /></label>
          <label>{tx('Emergency contact name', 'Яаралтай холбоо барих хүн')}<input value={draft.emergencyName ?? ''} maxLength={120} onChange={event => setDraft({ ...draft, emergencyName: event.target.value })} /></label>
          <label>{tx('Emergency contact phone', 'Утас')}<input value={draft.emergencyPhone ?? ''} maxLength={40} inputMode="tel" onChange={event => setDraft({ ...draft, emergencyPhone: event.target.value })} /></label>
          <label className="is-wide bc-check"><input type="checkbox" checked={draft.checkinConsent} onChange={event => setDraft({ ...draft, checkinConsent: event.target.checked })} />
            <span>{tx('I agree to check in at the clinic kiosk with my palm and face. The kiosk only confirms who I am.', 'Эмнэлгийн киоскт алга, нүүрээрээ бүртгүүлэхийг зөвшөөрч байна. Киоск зөвхөн намайг таних зорилготой.')}</span></label>
          {error && <p className="pw-error is-wide" role="alert">{error}</p>}
          <div className="bc-actions is-wide"><button className="bc-btn" type="submit">{tx('Save', 'Хадгалах')}</button><button className="bc-btn is-ghost" type="button" onClick={() => setEditing(false)}>{tx('Cancel', 'Болих')}</button></div>
        </form>
      )}
      {!editing && (!biometrics.member || !biometrics.face) && (
        <p className="bc-hint"><ScanFace size={16} aria-hidden="true" />{tx('Kiosk check-in needs a B1Pay account with your face registered. Without it, reception checks you in.', 'Киоскоор бүртгүүлэхэд B1Pay бүртгэл, нүүр бүртгэлтэй байх ёстой. Үгүй бол ресепшн бүртгэнэ.')}</p>
      )}
    </GlassCard>
  )
}
