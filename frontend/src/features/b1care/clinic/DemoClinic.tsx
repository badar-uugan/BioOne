import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, HeartPulse, RotateCcw, UserCheck, Volume2, VolumeX, X } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { Link } from 'react-router-dom'
import { AutoCapture } from '../../account/AutoCapture'
import { FaceCapture } from '../../account/FaceCapture'
import { ScanVerify } from '../../b1pay/pos/ScanVerify'
import { call } from '../data/api'
import { useWhen } from '../format'
import { useCareLanguage } from '../i18n'
import { resetVoice, say, type Line } from './voice'
import '../care.css'

const CLINIC = 'clinic-bioone'
const CLINIC_NAME = 'BioOne Medical Center'
const RESET_MS = 7000

type Shown = { id: string; name: string; startsAt: number; doctorName: string; room: string; typeEn: string; typeMn: string; status: string; queueNo: number | null }
type Outcome = 'success' | 'no_appointment' | 'already_checked_in' | 'verification_failed' | 'wrong_clinic' | 'unknown' | 'error'
type Phase =
  | { name: 'idle' }
  | { name: 'detect'; attempt: number }                                        // camera on, looking for a palm or a face
  | { name: 'search'; modality: 'palm' | 'face' }                               // palm 1:N over today's patients
  | { name: 'confirm'; token: string; who: string }                             // face matched: "is this you?"
  | { name: 'face'; token: string; who: string; attempt: number }               // palm matched: face 1:1
  | { name: 'check' }                                                           // verifying face, looking up the appointment
  | { name: 'choose'; token: string; list: Shown[] }
  | { name: 'result'; outcome: Outcome; appointment?: Shown; error?: string }
  | { name: 'reception' }

const failLine: Record<Exclude<Outcome, 'success'>, Line> = { no_appointment: 'no_appointment', already_checked_in: 'already', verification_failed: 'unknown', wrong_clinic: 'no_appointment', unknown: 'unknown', error: 'unknown' }
const captureHelp: Record<string, [string, string]> = {
  poor_quality: ['The image was too dark, flat or blurry. Try again with better light.', 'Зураг харанхуй эсвэл бүдэг байна. Гэрэлтэй газар дахин оролдоно уу.'],
  no_face: ['No face was found. Look straight at the camera.', 'Нүүр олдсонгүй. Камер луу шууд харна уу.'],
  multiple_faces: ['Only one person at a time, please.', 'Нэг дор нэг хүн л харагдах ёстой.'],
  spoof_suspected: ['This looks like a photo or a screen. Show your real face to the camera.', 'Зураг эсвэл дэлгэц шиг харагдаж байна. Камерт өөрийн нүүрээ шууд харуулна уу.'],
  inconsistent_samples: ['Hold still and try again.', 'Хөдлөхгүй байж дахин оролдоно уу.'],
  network: ['Cannot reach the BioOne backend.', 'BioOne backend-тэй холбогдож чадсангүй.'],
  not_enrolled: ['No face is registered for this account.', 'Энэ бүртгэлд нүүр бүртгэлгүй байна.'],
}
const headline: Record<Exclude<Outcome, 'success'>, [string, string]> = {
  no_appointment: ['No appointment found', 'Захиалсан үзлэг олдсонгүй'], already_checked_in: ['Already checked in', 'Өмнө нь бүртгүүлсэн'],
  verification_failed: ['Verification failed', 'Баталгаажуулалт амжилтгүй'], wrong_clinic: ['This appointment is at another clinic', 'Энэ цаг өөр эмнэлэгт байна'],
  unknown: ['Patient not recognised', 'Өвчтөнийг танисангүй'], error: ['Could not check in', 'Бүртгэж чадсангүй'],
}

/** /b1care/demo-clinic: the self-service check-in kiosk. The camera and detectors are real. A palm crop is searched (1:N) only among
    patients who booked here today and agreed to biometric check-in, then the same person's face is verified 1:1. It shows a masked
    name, time, doctor, room and queue number and nothing medical. Reception can check a patient in by hand. */
export function DemoClinic() {
  const { tx, language } = useCareLanguage()
  const when = useWhen()
  const reduce = useReducedMotion()
  const [phase, setPhase] = useState<Phase>({ name: 'idle' })
  const [muted, setMuted] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const [attempt, setAttempt] = useState(1)
  const timers = useRef<number[]>([])
  const live = useRef({ language, muted })
  useEffect(() => { live.current = { language, muted } })
  useEffect(() => { document.title = 'B1Care Clinic | BioOne' }, [])
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 15_000); return () => clearInterval(t) }, [])
  const clear = () => { timers.current.forEach(window.clearTimeout); timers.current = [] }
  const speak = useCallback((line: Line) => say(line, live.current.language, live.current.muted), [])
  useEffect(() => () => { clear(); resetVoice() }, [])

  /** Back to the welcome screen. Nothing about the last patient stays in memory. */
  const idle = () => { clear(); resetVoice(); setPhase({ name: 'idle' }) }
  const detect = () => { clear(); resetVoice(); setAttempt(n => n + 1); setPhase({ name: 'detect', attempt }); speak('show_palm') }
  const result = (outcome: Outcome, appointment?: Shown, error?: string) => {
    if (outcome === 'success') { speak('success'); timers.current.push(window.setTimeout(() => speak('wait'), 1800)) } else speak(failLine[outcome])
    setPhase({ name: 'result', outcome, appointment, error })
    timers.current.push(window.setTimeout(idle, RESET_MS))
  }

  type CheckinReply = { state: Outcome | 'choose' | 'verification_failed'; appointment?: Shown; appointments?: Shown[]; token?: string }
  async function checkin(token: string, sample?: string, appointmentId?: string) {
    speak('checking'); setPhase({ name: 'check' })
    const reply = await call<CheckinReply>('/api/b1care/kiosk/checkin', { method: 'POST', body: { token, sample, appointment_id: appointmentId } })
    if (!reply.ok) return result('error', undefined, reply.error === 'token_expired' ? 'token_expired' : reply.error)
    const data = reply.data
    if (data.state === 'choose' && data.appointments && data.token) return setPhase({ name: 'choose', token: data.token, list: data.appointments })
    result(data.state as Outcome, data.appointment)
  }

  async function identify(samples: string[], modality: 'palm' | 'face') {
    speak('verifying'); setPhase({ name: 'search', modality })
    const reply = await call<{ state: 'matched' | 'unknown'; name?: string; needsFace?: boolean; token?: string }>('/api/b1care/kiosk/identify', { method: 'POST', body: { clinic_id: CLINIC, modality, samples } })
    if (!reply.ok) return result('error', undefined, reply.error)
    const d = reply.data
    if (d.state !== 'matched' || !d.token) return result('unknown')
    if (d.needsFace) { speak('look_camera'); return setPhase({ name: 'face', token: d.token, who: d.name ?? '', attempt: attempt + 1 }) }
    setPhase({ name: 'confirm', token: d.token, who: d.name ?? '' })
  }

  const openReception = () => { clear(); resetVoice(); setPhase({ name: 'reception' }) }
  const motionProps = reduce ? {} : { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 } }
  const good = phase.name === 'result' && phase.outcome === 'success'
  const bad = phase.name === 'result' && phase.outcome !== 'success'
  const errorText = phase.name === 'result' && phase.error
    ? captureHelp[phase.error] ? tx(...captureHelp[phase.error]) : phase.error === 'token_expired' ? tx('That took too long. Please start again.', 'Хугацаа хэтэрлээ. Дахин эхлүүлнэ үү.') : phase.error
    : ''

  return (
    <div className={`pw bc bc-gate ${good ? 'is-ok' : bad ? 'is-bad' : ''}`} data-theme="dark">
      <header className="bc-gate-top">
        <span className="bc-gate-brand"><HeartPulse size={22} aria-hidden="true" /> B1Care</span>
        <span className="bc-gate-where"><strong>{CLINIC_NAME}</strong><small>{when.date(now)} · {when.time(now)}</small></span>
        <span className="bc-gate-tools">
          <button type="button" className="pw-round" onClick={() => setMuted(value => !value)} aria-label={muted ? tx('Unmute voice', 'Дуу нээх') : tx('Mute voice', 'Дуу хаах')}>{muted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}</button>
          <Link className="pw-chip" to="/b1care" onClick={() => { clear(); resetVoice() }}><X size={16} aria-hidden="true" />{tx('Close kiosk', 'Киоск хаах')}</Link>
        </span>
      </header>

      <main className="bc-kiosk-main">
        <section className="bc-stage" aria-live="polite" aria-label={tx('Check-in', 'Бүртгэл')}>
          <motion.div key={phase.name === 'detect' ? `d${phase.attempt}` : phase.name === 'face' ? `f${phase.attempt}` : phase.name} className="bc-stage-in" {...motionProps} transition={{ duration: 0.22 }}>
            {phase.name === 'idle' && (
              <div className="bc-capture">
                <span className="bc-state-icon"><HeartPulse size={44} aria-hidden="true" /></span>
                <h1>{tx('Welcome. Check in for your appointment.', 'Тавтай морил. Үзлэгийн бүртгэлээ хийнэ үү.')}</h1>
                <p className="bc-help">{tx('Show your palm to the camera. Only patients booked here today are searched, and nothing medical is shown on this screen.', 'Алгаа камерт харуулна. Зөвхөн өнөөдөр энд цаг захиалсан хүмүүсийн дунд хайх бөгөөд дэлгэц дээр эмнэлгийн мэдээлэл гарахгүй.')}</p>
                <div className="bc-actions">
                  <button type="button" className="bc-btn" onClick={() => { speak('welcome'); window.setTimeout(detect, 0) }}>{tx('Start check-in', 'Бүртгэл эхлүүлэх')}</button>
                  <button type="button" className="bc-btn is-ghost" onClick={openReception}><UserCheck size={16} aria-hidden="true" />{tx('Reception', 'Ресепшн')}</button>
                </div>
              </div>
            )}
            {phase.name === 'detect' && (
              <div className="bc-capture">
                <h1>{tx('Show your palm or look at the camera', 'Алгаа харуулна уу эсвэл камер луу харна уу')}</h1>
                <AutoCapture key={phase.attempt} needed={2} onDone={(samples, how) => void identify(samples, how)} onCancel={idle} />
                <p className="pw-fine">{tx('Frames are not stored. Only a palm or face crop is sent.', 'Зураг хадгалагдахгүй. Зөвхөн алга эсвэл нүүрний хэсэг илгээгдэнэ.')}</p>
              </div>
            )}
            {phase.name === 'search' && <div className="bc-busy"><ScanVerify kind={phase.modality} state="busy" label={tx("Searching today's patients…", 'Өнөөдрийн өвчтөнүүдээс хайж байна…')} /></div>}
            {phase.name === 'confirm' && (
              <div className="bc-capture">
                <h1>{tx('Is this you?', 'Энэ та мөн үү?')}</h1>
                <p className="bc-who">{phase.who}</p>
                <div className="bc-actions">
                  <button type="button" className="bc-btn" onClick={() => void checkin(phase.token)}><Check size={16} aria-hidden="true" />{tx('Yes, check me in', 'Тийм, бүртгэнэ үү')}</button>
                  <button type="button" className="bc-btn is-ghost" onClick={idle}>{tx('Not me', 'Би биш')}</button>
                </div>
              </div>
            )}
            {phase.name === 'face' && (
              <div className="bc-capture">
                <h1>{tx('Look at the camera', 'Камер луу харна уу')}</h1>
                <p className="bc-who">{phase.who}</p>
                <FaceCapture key={phase.attempt} needed={1} onDone={samples => void checkin(phase.token, samples[0])} onCancel={idle} />
              </div>
            )}
            {phase.name === 'check' && <div className="bc-busy"><ScanVerify kind="face" state="busy" label={tx('Checking your appointment…', 'Үзлэгийн цагийг шалгаж байна…')} /></div>}
            {phase.name === 'choose' && (
              <div className="bc-capture">
                <h1>{tx('Which appointment?', 'Аль үзлэг вэ?')}</h1>
                <ul className="bc-choose">{phase.list.map(a => (
                  <li key={a.id}><button type="button" className="bc-choice" onClick={() => void checkin(phase.token, undefined, a.id)}>
                    <strong>{when.time(a.startsAt)} · {a.doctorName}</strong><small>{tx(a.typeEn, a.typeMn)} · {tx('Room', 'Өрөө')} {a.room}</small></button></li>))}</ul>
              </div>
            )}
            {phase.name === 'reception' && <Reception onPick={async id => { speak('checking'); setPhase({ name: 'check' }); const r = await call<CheckinReply>('/api/b1care/kiosk/manual', { method: 'POST', body: { clinic_id: CLINIC, appointment_id: id } }); if (r.ok) result(r.data.state as Outcome, r.data.appointment); else result('error', undefined, r.error) }} onBack={idle} />}
            {phase.name === 'result' && (
              <div className={`bc-result ${good ? 'is-ok' : 'is-bad'}`} role={good ? 'status' : 'alert'}>
                <motion.span className={`bc-state-icon ${good ? 'is-ok' : 'is-bad'}`} initial={reduce ? false : { scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 320, damping: 16 }}>
                  {good ? <Check size={52} aria-hidden="true" /> : <X size={52} aria-hidden="true" />}
                </motion.span>
                <h1>{good ? tx('Check-in successful', 'Бүртгэл амжилттай') : tx(...headline[phase.outcome as Exclude<Outcome, 'success'>])}</h1>
                {phase.appointment && (
                  <dl className="bc-receipt">
                    <div><dt>{tx('Patient', 'Өвчтөн')}</dt><dd>{phase.appointment.name}</dd></div>
                    <div><dt>{tx('Appointment', 'Цаг')}</dt><dd>{when.time(phase.appointment.startsAt)}</dd></div>
                    <div><dt>{tx('Doctor', 'Эмч')}</dt><dd>{phase.appointment.doctorName}</dd></div>
                    <div><dt>{tx('Room', 'Өрөө')}</dt><dd>{phase.appointment.room}</dd></div>
                    {good && <div><dt>{tx('Queue number', 'Дугаар')}</dt><dd className="bc-queue-big">{phase.appointment.queueNo}</dd></div>}
                  </dl>
                )}
                {good && <p className="bc-help">{tx('Please wait in the waiting area. The doctor will call you.', 'Хүлээлгийн хэсэгт түр хүлээнэ үү. Эмч таныг дуудна.')}</p>}
                {bad && <p className="bc-help">{tx('Please ask reception for help.', 'Ресепшнээс тусламж авна уу.')}</p>}
                {errorText && <p className="bc-help">{errorText}</p>}
                <span className="bc-countdown" aria-hidden="true"><span style={{ animationDuration: `${RESET_MS}ms` }} /></span>
                <div className="bc-actions">
                  <button type="button" className="bc-btn" onClick={idle}><RotateCcw size={16} aria-hidden="true" />{good ? tx('Next patient', 'Дараагийн өвчтөн') : tx('Try again', 'Дахин оролдох')}</button>
                  {bad && <button type="button" className="bc-btn is-ghost" onClick={openReception}><UserCheck size={16} aria-hidden="true" />{tx('Reception', 'Ресепшн')}</button>}
                </div>
              </div>
            )}
          </motion.div>
        </section>
      </main>
      <p className="bc-gate-foot">{tx('Fictional demo clinic. Biometrics only confirm who you are: no diagnosis, no medical data on this screen.', 'Зохиомол demo эмнэлэг. Биометр нь зөвхөн таныг таньдаг: онош, эмнэлгийн мэдээлэл энэ дэлгэцэнд гарахгүй.')}</p>
    </div>
  )
}

/** Reception fallback: needs a signed-in account (the operator), lists today's bookings with masked names. */
function Reception({ onPick, onBack }: { onPick: (id: string) => void; onBack: () => void }) {
  const { tx } = useCareLanguage()
  const when = useWhen()
  const [list, setList] = useState<Shown[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    void call<{ appointments: Shown[] }>(`/api/b1care/kiosk/${CLINIC}/today`).then(r => { if (!live) return; if (r.ok) setList(r.data.appointments); else setError(r.status === 401 ? 'login' : r.error) })
    return () => { live = false }
  }, [])
  return (
    <div className="bc-capture">
      <h1>{tx('Reception check-in', 'Ресепшний бүртгэл')}</h1>
      <p className="bc-help">{tx('Check the visitor’s ID, then pick the appointment. It is logged as a manual check-in.', 'Иргэний үнэмлэхийг шалгаад цагийг сонгоно. Гар аргаар бүртгэсэн гэж тэмдэглэгдэнэ.')}</p>
      {error === 'login' && <p className="bc-help">{tx('Sign in with a BioOne account to use reception.', 'Ресепшн ашиглахын тулд BioOne бүртгэлээрээ нэвтэрнэ үү.')} <Link to="/login?next=/b1care/dashboard">{tx('Sign in', 'Нэвтрэх')}</Link></p>}
      {list && !list.length && <p className="bc-help">{tx('No appointments today.', 'Өнөөдөр цаг алга.')}</p>}
      <ul className="bc-choose">{(list ?? []).map(a => (
        <li key={a.id}><button type="button" className="bc-choice" disabled={a.status !== 'scheduled'} onClick={() => onPick(a.id)}>
          <strong>{when.time(a.startsAt)} · {a.name}</strong><small>{a.doctorName} · {tx('Room', 'Өрөө')} {a.room}{a.status !== 'scheduled' ? ` · ${a.status}` : ''}</small></button></li>))}</ul>
      <button type="button" className="bc-btn is-ghost" onClick={onBack}>{tx('Back', 'Буцах')}</button>
    </div>
  )
}
