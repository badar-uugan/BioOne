import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, Check, RotateCcw, TicketCheck, UserCheck, Volume2, VolumeX, X } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { Link, useSearchParams } from 'react-router-dom'
import { AutoCapture } from '../../account/AutoCapture'
import { ScanVerify } from '../../b1pay/pos/ScanVerify'
import { eventOf, orgs, useOrganizerState, usePassState, type Entry, type EventItem, type Level, type Pass, type Reason } from '../data/store'
import { gateHolders, gateIdentify, gateManual, type GateResult, type GateVerdict } from '../data/gate'
import { levelLabel, reasonLabel, useCatalog, useWhen } from '../format'
import { useB1passLanguage } from '../i18n'
import { Cover } from '../ui'
import { resetVoice, say, type Line } from './voice'
import '../pass.css'

/**
 * The gate kiosk. The camera and the palm / face detectors are real (the same capture as the B1Pay POS and the B1Attend terminal).
 * A palm or face crop goes to the BioOne backend, which searches ONLY the accounts that hold a pass for this event (1:N, scoped).
 * The match is then checked against the pass (the real rules in `admit`).
 */
type Phase =
  | { name: 'scan'; attempt: number; busy: boolean; modality: 'palm' | 'face'}
  | { name: 'result'; verdict?: GateVerdict; error?: string}

const RESET_MS = 4200
let attemptSeq = 1
const failLine: Record<Reason, Line> = { unknown: 'unknown', face: 'unknown', no_pass: 'wrong_gate', used: 'used', expired: 'expired', wrong_gate: 'wrong_gate', cancelled: 'wrong_gate', upcoming: 'wrong_gate' }
const captureHelp: Record<string, [string, string]> = {
  poor_quality: ['The image was too dark, flat or blurry. Try again with better light.', 'Зураг харанхуй эсвэл бүдэг байна. Гэрэлтэй газар дахин оролдоно уу.'],
  no_face: ['No face was found. Look straight at the camera.', 'Нүүр олдсонгүй. Камер луу шууд харна уу.'],
  multiple_faces: ['Only one person at a time, please.', 'Нэг дор нэг хүн л харагдах ёстой.'],
  spoof_suspected: ['This looks like a photo or a screen. Show your real face to the camera.', 'Зураг эсвэл дэлгэц шиг харагдаж байна. Камерт өөрийн нүүрээ шууд харуулна уу.'],
  inconsistent_samples: ['Hold still and try again.', 'Хөдлөхгүй байж дахин оролдоно уу.'],
  network: ['Cannot reach the BioOne backend.', 'BioOne backend-тэй холбогдож чадсангүй.'],
}

export function DemoGate() {
  const { language } = useB1passLanguage()
  const [params] = useSearchParams()
  const state = usePassState()
  const events = state.events
  const asked = params.get('event')
  const [eventId, setEventId] = useState(asked && events.some(item => item.id === asked) ? asked : null)
  const [gateChoice, setGateChoice] = useState<Level | null>(null)
  const [started, setStarted] = useState(Boolean(asked && events.some(item => item.id === asked)))
  const [muted, setMuted] = useState(false)
  const event = eventOf(state, eventId ?? events[0]?.id ?? '')
  const allowed: Level[] = event?.kind === 'membership' ? ['membership'] : ['general', 'vip']
  const gate: Level = gateChoice && allowed.includes(gateChoice) ? gateChoice : allowed[0]
  useEffect(() => { document.title = 'B1Pass Gate | BioOne' }, [])

  if (!started || !event) {
    return <GateSetup events={events} eventId={eventId ?? events[0]?.id} gate={gate} onEvent={id => { setEventId(id); setGateChoice(null) }} onGate={setGateChoice} onOpen={() => { if (!eventId && events[0]) setEventId(events[0].id); setStarted(true) }} />
  }
  return <Kiosk key={`${event.id}-${gate}`} eventId={event.id} gate={gate} muted={muted} onMute={() => setMuted(value => !value)}
    onExit={() => { resetVoice(); setStarted(false); setEventId(null) }} language={language} />
}

function Kiosk({ eventId, gate, muted, onMute, onExit, language }: {
  eventId: string; gate: Level; muted: boolean; onMute: () => void; onExit: () => void; language: 'mn' | 'en'
}) {
  const { tx } = useB1passLanguage()
  const when = useWhen()
  const cat = useCatalog()
  const reduce = useReducedMotion()
  const state = usePassState()
  const event = eventOf(state, eventId)!
  const org = orgs.find(item => item.id === event.orgId)
  const organizer = useOrganizerState(event.orgId, 4000)
  const [local, setLocal] = useState<Entry[]>([]) // this kiosk's own decisions, so the list works before the organizer feed answers
  const [holders, setHolders] = useState<Pass[]>([])
  const [phase, setPhase] = useState<Phase>({ name: 'scan', attempt: 1, busy: false, modality: 'palm' })
  const [manual, setManual] = useState(false)
  const timers = useRef<number[]>([])
  const live = useRef({ language, muted })
  useEffect(() => { live.current = { language, muted } })
  const clear = () => { timers.current.forEach(window.clearTimeout); timers.current = [] }
  const speak = useCallback((line: Line) => say(line, live.current.language, live.current.muted), [])
  useEffect(() => { speak('show_palm'); return () => { clear(); resetVoice() } }, [speak])

  const next = () => { clear(); resetVoice(); setManual(false); setPhase({ name: 'scan', attempt: ++attemptSeq, busy: false, modality: 'palm' }); speak('show_palm') }
  const showResult = (verdict: GateVerdict | undefined, error?: string) => {
    if (verdict) setLocal(list => [verdict.entry, ...list.filter(item => item.id !== verdict.entry.id)])
    if (verdict) speak(verdict.decision === 'granted' ? 'granted' : failLine[verdict.reason ?? 'unknown'])
    else speak('unknown')
    setPhase({ name: 'result', verdict, error })
    timers.current.push(window.setTimeout(next, RESET_MS))
    organizer.reload()
  }
  const finish = (result: GateResult) => (result.ok ? showResult(result.verdict, result.verdict.holders === 0 ? 'no_accounts' : undefined) : showResult(undefined, result.error))

  /** Real recognition: the crop goes to the backend, which searches only the holders of a pass for this event, checks the pass and logs the entry. */
  async function identify(samples: string[], modality: 'palm' | 'face', attempt: number) {
    speak('checking')
    setPhase({ name: 'scan', attempt, busy: true, modality })
    finish(await gateIdentify(eventId, gate, modality, samples))
  }
  const openManual = async () => { clear(); setHolders(await gateHolders(eventId)); setManual(true) }

  const mine = [...local, ...organizer.entries.filter(entry => !local.some(item => item.id === entry.id))].filter(entry => entry.eventId === eventId).sort((a, b) => b.at - a.at)
  const granted = mine.filter(entry => entry.decision === 'granted').length
  const good = phase.name === 'result' && phase.verdict?.decision === 'granted'
  const verdict = phase.name === 'result' ? phase.verdict : undefined
  const motionProps = reduce ? {} : { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 } }
  const errorText = phase.name === 'result' && phase.error
    ? phase.error === 'no_accounts'
      ? tx('No signed-in account holds a pass for this event yet. Buy one with your account first.', 'Энэ арга хэмжээний пасстай бүртгэлтэй хэрэглэгч алга. Эхлээд өөрийн бүртгэлээр пасс аваарай.')
      : captureHelp[phase.error] ? tx(...captureHelp[phase.error]) : phase.error
    : ''
  return (
    <div className={`pw bp bp-gate ${phase.name === 'result' ? (good ? 'is-ok' : 'is-bad') : ''}`} data-theme="dark">
      <header className="bp-gate-top">
        <span className="bp-gate-brand"><TicketCheck size={22} aria-hidden="true" /> B1Pass</span>
        <span className="bp-gate-where"><strong>{org?.name}</strong><small>{cat(event.title)} · {tx(...levelLabel[gate])} {tx('entrance', 'хаалга')}</small></span>
        <span className="bp-gate-tools">
          <button type="button" className="pw-round" onClick={onMute} aria-label={muted ? tx('Unmute voice', 'Дуу нээх') : tx('Mute voice', 'Дуу хаах')}>{muted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}</button>
          <button type="button" className="pw-chip" onClick={onExit}><X size={16} aria-hidden="true" />{tx('Close gate', 'Хаалга хаах')}</button>
        </span>
      </header>

      <main className="bp-gate-main">
        <section className="bp-stage" aria-live="polite" aria-label={tx('Scanner', 'Уншигч')}>
          <motion.div key={phase.name === 'result' ? 'result' : phase.busy ? 'busy' : `scan-${phase.attempt}`} className="bp-stage-in" {...motionProps} transition={{ duration: 0.22 }}>
              {phase.name === 'scan' && !phase.busy && (
                <div className="bp-capture">
                  <h1>{tx('Show your palm or look at the camera', 'Алгаа харуулна уу эсвэл камер луу харна уу')}</h1>
                  <AutoCapture key={phase.attempt} needed={2} onDone={(samples, how) => void identify(samples, how, phase.attempt)} onCancel={onExit} />
                  <p className="pw-fine">{tx('Frames are not stored. Only a palm or face crop is sent, and only holders of a pass for this event are searched.', 'Зураг хадгалагдахгүй. Зөвхөн алга эсвэл нүүрний хэсэг илгээгдэх бөгөөд зөвхөн энэ арга хэмжээний пасстай хүмүүсийн дунд хайна.')}</p>
                </div>
              )}
              {phase.name === 'scan' && phase.busy && (
                <div className="bp-busy">
                  <ScanVerify kind={phase.modality} state="busy" label={tx('Searching pass holders for this event…', 'Энэ арга хэмжээний пасс эзэмшигчдээс хайж байна…')} />
                </div>
              )}
              {phase.name === 'result' && (
                <div className={`bp-result ${good ? 'is-ok' : 'is-bad'}`} role={good ? 'status' : 'alert'}>
                  <motion.span className={`bp-state-icon ${good ? 'is-ok' : 'is-bad'}`} initial={reduce ? false : { scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 320, damping: 16 }}>
                    {good ? <Check size={52} aria-hidden="true" /> : <X size={52} aria-hidden="true" />}
                  </motion.span>
                  <h1>{good ? tx('Access granted', 'Нэвтрэх эрх баталгаажлаа') : verdict ? tx('Access denied', 'Нэвтрэх эрхгүй') : tx('Could not check', 'Шалгаж чадсангүй')}</h1>
                  {good && verdict?.pass && (
                    <dl className="bp-receipt">
                      <div><dt>{tx('Name', 'Нэр')}</dt><dd>{verdict.pass.holder}</dd></div>
                      <div><dt>{tx('Pass', 'Пасс')}</dt><dd>{event.types.find(type => type.id === verdict.pass?.typeId)?.name}</dd></div>
                      <div><dt>{tx('Seat / area', 'Суудал / бүс')}</dt><dd>{verdict.pass.seat}</dd></div>
                      <div><dt>{tx('Time', 'Цаг')}</dt><dd>{when.time(verdict.entry.at)}</dd></div>
                    </dl>
                  )}
                  {!good && verdict && <p className="bp-why">{tx(...reasonLabel[verdict.reason ?? 'no_pass'])}</p>}
                  {errorText && <p className="bp-help">{errorText}</p>}
                  <span className="bp-countdown" aria-hidden="true"><span style={{ animationDuration: `${RESET_MS}ms` }} /></span>
                  <div className="bp-actions">
                    <button type="button" className="bp-btn" onClick={next}><RotateCcw size={16} aria-hidden="true" />{good ? tx('Next person', 'Дараагийн хүн') : tx('Try again', 'Дахин оролдох')}</button>
                    {!good && verdict && <button type="button" className="bp-btn is-ghost" onClick={() => void openManual()}><UserCheck size={16} aria-hidden="true" />{tx('Manual verification', 'Гар аргаар шалгах')}</button>}
                  </div>
                </div>
              )}
          </motion.div>
        </section>

        <aside className="bp-side" aria-label={tx('Gate', 'Хаалга')}>
          <div className="bp-venue-card">
            <Cover category={event.category} image={event.image} className="is-large" />
            <strong>{org?.name}</strong>
            <small>{cat(event.title)}</small>
            <dl className="bp-facts">
              <div><dt>{tx('Entered', 'Нэвтэрсэн')}</dt><dd>{granted}</dd></div>
              <div><dt>{tx('Denied', 'Татгалзсан')}</dt><dd>{mine.length - granted}</dd></div>
            </dl>
          </div>
          <ul className="bp-feed" aria-label={tx('Recent entries', 'Сүүлийн нэвтрэлт')}>
            {mine.slice(0, 5).map(entry => (
              <li key={entry.id}>
                <span className={`bp-dot ${entry.decision === 'granted' ? 'is-ok' : 'is-bad'}`} aria-hidden="true" />
                <span><strong>{entry.holder ?? tx('Unknown', 'Танигдаагүй')}</strong><small>{when.time(entry.at)}{entry.decision === 'denied' && entry.reason ? ` · ${tx(...reasonLabel[entry.reason])}` : ''}</small></span>
              </li>
            ))}
          </ul>
        </aside>
      </main>

      {manual && (
        <div className="bp-manual" role="dialog" aria-label={tx('Manual verification', 'Гар аргаар шалгах')}>
          <h2>{tx('Manual verification', 'Гар аргаар шалгах')}</h2>
          <p className="pw-fine">{tx('The operator checks the visitor’s ID, then picks the pass holder. The entry is logged like any other.', 'Оператор иргэний үнэмлэхийг шалгаад эзэмшигчийг сонгоно. Бүртгэлд ердийнхөөр орно.')}</p>
          {!holders.length && <p className="pw-fine">{tx('No pass holders to pick from (sign in to use manual verification).', 'Сонгох эзэмшигч алга (гар аргаар шалгахад нэвтэрсэн байх ёстой).')}</p>}
          <ul>{holders.slice(0, 8).map(pass => (
            <li key={pass.id}><button type="button" className="bp-btn is-ghost" onClick={async () => { setManual(false); finish(await gateManual(eventId, gate, pass.id)) }}>{pass.holder}</button></li>
          ))}</ul>
          <button type="button" className="bp-btn is-ghost" onClick={next}>{tx('Cancel', 'Болих')}</button>
        </div>
      )}
    </div>
  )
}

const GATE_HELP: Record<Level, [string, string]> = {
  general: ['Admits general and VIP passes.', 'Ерөнхий болон VIP пассыг нэвтрүүлнэ.'],
  vip: ['VIP passes only.', 'Зөвхөн VIP пасс.'],
  membership: ['Admits active memberships.', 'Идэвхтэй гишүүнчлэлийг нэвтрүүлнэ.'],
}

/** Step 1: pick the venue. Step 2: pick the entrance (only the ones that fit the venue). Then open the gate. */
function GateSetup({ events, eventId, gate, onEvent, onGate, onOpen }: {
  events: EventItem[]; eventId?: string; gate: Level; onEvent: (id: string) => void; onGate: (gate: Level) => void; onOpen: () => void
}) {
  const { tx } = useB1passLanguage()
  const when = useWhen()
  const cat = useCatalog()
  const state = usePassState()
  const [now] = useState(() => Date.now())
  const chosen = events.find(item => item.id === eventId)
  const options: Level[] = chosen?.kind === 'membership' ? ['membership'] : ['general', 'vip']
  const org = orgs.find(item => item.id === chosen?.orgId)
  const status = (item: EventItem) => item.kind === 'membership' ? tx('Membership', 'Гишүүнчлэл')
    : item.startsAt <= now && item.endsAt >= now ? tx('Live now', 'Одоо болж байна') : tx('Starts', 'Эхлэх') + ' ' + when.both(item.startsAt)
  return (
    <div className="pw bp bp-gate bp-setup" data-theme="dark">
      <header className="bp-setup-top">
        <Link to="/b1pass/demo-organizer" className="pw-back"><ArrowLeft size={16} aria-hidden="true" />{tx('Organizer demo', 'Зохион байгуулагч')}</Link>
        <span className="bp-gate-brand"><TicketCheck size={20} aria-hidden="true" /> B1Pass</span>
      </header>
      <main className="bp-setup-main">
        <div className="bp-setup-intro">
          <h1>{tx('Open a gate', 'Хаалга нээх')}</h1>
          <p>{tx('Choose where you are, then the entrance. Guests scan a palm or face; the gate checks their pass.', 'Хаана байгаагаа, дараа нь хаалгаа сонгоно. Зочид алга эсвэл нүүрээ уншуулахад хаалга пассыг шалгана.')}</p>
        </div>
        <section className="bp-step" aria-labelledby="step-venue">
          <h2 id="step-venue"><span>1</span>{tx('Venue', 'Байгууллага')}</h2>
          <ul className="bp-venues">
            {events.map(item => {
              const org2 = orgs.find(entry => entry.id === item.orgId)
              const picked = item.id === eventId
              const live = item.kind === 'event' && item.startsAt <= now && item.endsAt >= now
              const holders = state.passes.filter(pass => pass.eventId === item.id && !pass.cancelled).length
              return (
                <li key={item.id}>
                  <button type="button" className="bp-venue" aria-pressed={picked} onClick={() => onEvent(item.id)}>
                    <span className="bp-venue-pic">
                      <Cover category={item.category} image={item.image} />
                      {picked && <i className="bp-venue-check" aria-hidden="true"><Check size={14} strokeWidth={3} /></i>}
                      <em className={live ? 'is-live' : ''}>{status(item)}</em>
                    </span>
                    <strong>{org2?.name}</strong>
                    <small>{cat(item.title)} · {holders} {tx('passes', 'пасс')}</small>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
        <aside className="bp-setup-side" aria-label={tx('Gate summary', 'Хаалгын тохиргоо')}>
          <section className="bp-step" aria-labelledby="step-gate">
            <h2 id="step-gate"><span>2</span>{tx('Entrance', 'Хаалгын төрөл')}</h2>
            <div className="bp-gates" role="radiogroup" aria-labelledby="step-gate">
              {options.map(item => (
                <button key={item} type="button" role="radio" aria-checked={gate === item} className="bp-gate-opt" onClick={() => onGate(item)}>
                  <strong>{tx(...levelLabel[item])} {tx('entrance', 'хаалга')}</strong>
                  <small>{tx(...GATE_HELP[item])}</small>
                </button>
              ))}
            </div>
          </section>
          <div className="bp-setup-bar">
            <span className="bp-setup-pick"><strong>{org?.name}</strong><small>{tx(...levelLabel[gate])} {tx('entrance', 'хаалга')}</small></span>
            <button type="button" className="bp-btn" disabled={!chosen} onClick={onOpen}>{tx('Open gate', 'Хаалга нээх')}</button>
          </div>
        </aside>
      </main>
    </div>
  )
}
