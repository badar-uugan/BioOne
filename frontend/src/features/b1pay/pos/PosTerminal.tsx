import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { CameraOff, Check, Delete, Hand, Receipt, RotateCcw, ScanFace, SlidersHorizontal, Timer, X } from 'lucide-react'
import { usePayClient } from '../data/client'
import { attachRealMatch, countAttempt } from '../data/demo'
import { PalmCapture } from '../../account/PalmCapture'
import { FaceCapture } from '../../account/FaceCapture'
import { identifyPalm, palmBackendAvailable } from './realPalm'
import { identifyFace } from './realFace'
import { ApiError, MERCHANT, type Customer, type HistoryRow, type Intent, type Modality, type PayClient } from '../data/types'
import { money, useFormat } from '../format'
import { useB1payLanguage } from '../i18n'
import { feedback } from './feedback'
import { placeholderFrame } from '../../../shared/placeholderFrame'
import { useCamera } from './useCamera'
import { Detector, type Detected } from './Detector'

type Match = { customer: string; score: number; token: string; pinRequired: boolean }
type Paid = { amount: number; customer: string; balance: number; txId: string; at: number; modality: Modality }
type Phase =
  | { name: 'amount' }
  | { name: 'scanning'; intent: Intent; busy: boolean; noCamera: boolean; attempt: number; reason?: string }
  | { name: 'matched'; intent: Intent; match: Match }
  | { name: 'pin'; intent: Intent; match: Match; reason?: string }
  | { name: 'paying'; intent: Intent; match: Match }
  | { name: 'success'; paid: Paid }
  | { name: 'failed'; reason: string }

const STEPS = ['Amount', 'Scan', 'Confirm', 'Receipt'] as const
const stepOf: Record<Phase['name'], number> = { amount: 0, scanning: 1, matched: 2, pin: 2, paying: 2, success: 3, failed: 3 }
const QUICK = [3_500, 8_500, 15_000, 120_000]
const HOLD_MS = 2200 // how long the hand/face must stay in the guide before the frame is taken
const MATCH_SHOW_MS = 1100 // "recognised" card stays this long before the charge
const IDLE_AFTER_MS = 15_000 // receipt returns to the amount screen on its own
const reasonOf = (e: unknown) => (e instanceof ApiError ? e.reason : 'network')

export function PosTerminal() {
  const client = usePayClient()
  if (!client) return <p className="pos-copy">…</p>
  return <Terminal client={client} />
}

function Terminal({ client }: { client: PayClient }) {
  const { t, language } = useB1payLanguage()
  const format = useFormat()
  const reduce = useReducedMotion()
  const { attach: attachVideo, state: cameraState, start: startCamera, stop: stopCamera, capture } = useCamera()
  const [phase, setPhase] = useState<Phase>({ name: 'amount' })
  const [amount, setAmount] = useState('8500')
  const [amountError, setAmountError] = useState('')
  const [modality, setModality] = useState<Modality>('palm')
  const [subject, setSubject] = useState<string | null>(null)
  const [pin, setPin] = useState('')
  const [customers, setCustomers] = useState<Customer[]>([])
  const [history, setHistory] = useState<HistoryRow[]>([])
  const [offline, setOffline] = useState(false)
  const [palmBackend, setPalmBackend] = useState(false) // BioOne backend reachable: real 1:N palm search
  const [useRealPalm, setUseRealPalm] = useState(true)
  const [realGallery, setRealGallery] = useState(0)
  // auto: the camera finds a palm (left/right) or a face by itself; manual: the old palm/face buttons
  // (used when MediaPipe cannot load, e.g. model files missing or camera refused).
  const [detect, setDetect] = useState<'auto' | 'manual'>('auto')
  const [detected, setDetected] = useState<Detected | null>(null)
  // Real recognition (palm or face) needs the BioOne backend; the toggle below can force the simulation.
  const isReal = (m: Modality) => palmBackend && useRealPalm && (m === 'palm' || m === 'face')
  const real = isReal(modality)
  const idemKey = useRef<{ token: string; key: string } | null>(null) // retries reuse it; a new scan gets a new one
  const live = useRef({ subject, modality, language, real: false }) // read by timers without restarting them
  useEffect(() => { live.current = { subject, modality, language, real } })

  const refresh = useCallback(() =>
    Promise.all([client.terminalHistory(), client.customers()]).then(
      ([h, c]) => { setHistory(h); setCustomers(c); setSubject(prev => prev ?? c[0]?.id ?? ''); setOffline(false) },
      () => setOffline(true),
    ), [client])
  useEffect(() => { void refresh() }, [refresh])
  useEffect(() => {
    let alive = true
    if (client.mode === 'demo') void palmBackendAvailable().then(ok => { if (alive) setPalmBackend(ok) })
    return () => { alive = false }
  }, [client.mode])

  const intent = 'intent' in phase ? phase.intent : null
  const step = stepOf[phase.name]

  const fail = useCallback((reason: string) => {
    stopCamera()
    feedback.failure(reason, live.current.language)
    setPhase({ name: 'failed', reason })
  }, [stopCamera])

  const reset = useCallback(() => {
    stopCamera()
    setPhase(prev => {
      if ('intent' in prev && prev.name !== 'paying') void client.cancel(prev.intent.intent_id).catch(() => {})
      return { name: 'amount' }
    })
    idemKey.current = null
    setPin('')
    setDetected(null)
  }, [client, stopCamera])

  function press(key: string) {
    setAmountError('')
    setAmount(prev => {
      if (key === 'del') return prev.slice(0, -1)
      const next = (prev === '0' ? '' : prev) + key
      return next.length > 8 ? prev : next
    })
  }

  async function charge(event: React.FormEvent) {
    event.preventDefault()
    const value = Number(amount)
    if (!/^\d+$/.test(amount) || !Number.isSafeInteger(value) || value < 1) return setAmountError('Enter a positive whole amount.')
    try {
      const created = await client.createIntent(value)
      setDetected(null)
      setPhase({ name: 'scanning', intent: created, busy: false, noCamera: false, attempt: 1 })
      if (detect === 'auto') return feedback.prompt('present', language) // Detector opens its own camera
      feedback.prompt(modality === 'palm' ? 'place_palm' : 'look_camera', language)
      if (!real) await startCamera('user') // PalmCapture opens its own camera
    } catch { setOffline(true) }
  }

  function withoutCamera(current: Intent) {
    stopCamera()
    setPhase({ name: 'scanning', intent: current, busy: false, noCamera: true, attempt: Date.now() })
  }

  function rescan(current: Intent, noCamera: boolean) {
    setPhase({ name: 'scanning', intent: current, busy: false, noCamera, attempt: Date.now() })
    if (!noCamera && !real && cameraState !== 'on') void startCamera('user')
  }

  const pay = useCallback(async (current: Intent, match: Match, pinValue = '') => {
    if (idemKey.current?.token !== match.token) idemKey.current = { token: match.token, key: crypto.randomUUID() }
    setPhase({ name: 'paying', intent: current, match })
    try {
      const r = await client.confirm(current.intent_id, match.token, idemKey.current.key, pinValue)
      if (r.status === 'paid') {
        feedback.success(live.current.language) // only after the server (or demo ledger) says paid
        setPhase({ name: 'success', paid: { amount: r.amount, customer: r.customer, balance: r.balance_after, txId: r.transaction_id, at: Date.now() / 1000, modality: live.current.modality } })
      } else if (r.reason === 'pin_required') {
        idemKey.current = null // a different PIN is a different request
        feedback.pin(live.current.language)
        setPhase({ name: 'pin', intent: current, match, reason: pinValue ? r.reason : undefined })
      } else fail(r.reason)
    } catch (e) { fail(reasonOf(e)) }
    finally { setPin(''); void refresh() }
  }, [client, fail, refresh])

  const scan = useCallback(async (current: Intent, noCamera: boolean, attempt: number) => {
    const frame = noCamera ? await placeholderFrame() : await capture()
    if (!frame) return
    feedback.scan()
    setPhase({ name: 'scanning', intent: current, busy: true, noCamera, attempt })
    const { subject: who, modality: how, language: lang } = live.current
    try {
      const r = await client.identify(current.intent_id, frame, how, who || null)
      if (!r.matched) {
        if (r.reason === 'intent_not_open' || r.reason === 'too_many_attempts') return fail(r.reason)
        feedback.failure(r.reason, lang)
        return setPhase({ name: 'scanning', intent: current, busy: false, noCamera, attempt, reason: r.reason })
      }
      stopCamera() // stop capturing as soon as there is a candidate
      feedback.matched()
      const match = { customer: r.customer, score: r.score, token: r.identify_token, pinRequired: r.pin_required }
      if (r.pin_required) feedback.pin(lang)
      setPhase(r.pin_required ? { name: 'pin', intent: current, match } : { name: 'matched', intent: current, match })
    } catch (e) {
      const reason = reasonOf(e)
      if (reason === 'intent_not_open' || reason === 'too_many_attempts') return fail(reason)
      setPhase({ name: 'scanning', intent: current, busy: false, noCamera, attempt, reason })
    }
  }, [capture, client, fail, stopCamera])

  // Real palm: PalmCapture hands over MediaPipe ROIs, the backend searches all B1Pay palms (1:N).
  const realScan = useCallback(async (current: Intent, samples: string[], attempt: number) => {
    const lang = live.current.language
    const gate = countAttempt(current.intent_id)
    if (gate !== 'ok') return fail(gate)
    feedback.scan()
    setPhase({ name: 'scanning', intent: current, busy: true, noCamera: false, attempt })
    const how = live.current.modality
    const r = how === 'face' ? await identifyFace(samples) : await identifyPalm(samples)
    setRealGallery(r.gallerySize)
    if (!r.matched) {
      feedback.failure(r.reason, lang)
      return setPhase({ name: 'scanning', intent: current, busy: false, noCamera: false, attempt, reason: r.reason })
    }
    const id = await attachRealMatch(current.intent_id, { userId: r.userId, displayName: r.displayName, score: r.score }, how)
    if (!id.matched) return fail(id.reason)
    feedback.matched()
    const match = { customer: id.customer, score: id.score, token: id.identify_token, pinRequired: id.pin_required }
    if (id.pin_required) feedback.pin(lang)
    setPhase(id.pin_required ? { name: 'pin', intent: current, match } : { name: 'matched', intent: current, match })
  }, [fail])

  // Auto mode: the Detector owns the camera until it has seen a palm or a face.
  const detecting = phase.name === 'scanning' && detect === 'auto' && !detected && !phase.noCamera

  function found(current: Intent, what: Detected) {
    setModality(what.modality)
    setDetected(what)
    feedback.prompt(what.modality === 'palm' ? 'place_palm' : 'look_camera', language)
    const nextReal = isReal(what.modality)
    if (!nextReal) void startCamera('user')
    setPhase({ name: 'scanning', intent: current, busy: false, noCamera: false, attempt: Date.now() })
  }

  function detectorUnavailable() {
    setDetect('manual')
    feedback.prompt(modality === 'palm' ? 'place_palm' : 'look_camera', language)
    if (!real) void startCamera('user')
  }

  // Camera refused or missing: continue with a placeholder frame so the demo never dead-ends.
  const cameraFailed = phase.name === 'scanning' && !detecting && !phase.noCamera && !real && (cameraState === 'denied' || cameraState === 'unavailable')

  // Auto-capture: once the camera shows a picture, hold for HOLD_MS, then take one frame.
  const ready = phase.name === 'scanning' && !detecting && !real && !phase.busy && !phase.reason && (phase.noCamera || cameraState === 'on')
  const scanKey = phase.name === 'scanning' ? phase.attempt : 0
  useEffect(() => {
    if (!ready || phase.name !== 'scanning') return
    const timer = setTimeout(() => void scan(phase.intent, phase.noCamera, phase.attempt), HOLD_MS)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- restart only for a new attempt
  }, [ready, scanKey])

  // Recognised without PIN: show who was found for a moment, then charge.
  useEffect(() => {
    if (phase.name !== 'matched') return
    const timer = setTimeout(() => void pay(phase.intent, phase.match), MATCH_SHOW_MS)
    return () => clearTimeout(timer)
  }, [phase, pay])

  // Receipt goes back to idle by itself, like a real terminal.
  useEffect(() => {
    if (phase.name !== 'success') return
    const timer = setTimeout(reset, IDLE_AFTER_MS)
    return () => clearTimeout(timer)
  }, [phase.name, reset])

  const anim = reduce ? {} : { initial: { opacity: 0, y: 12, scale: 0.98 }, animate: { opacity: 1, y: 0, scale: 1 }, exit: { opacity: 0, y: -12, scale: 0.98 } }
  const galleryCount = customers.length

  return (
    <div className="pos-grid">
      <div className="pos-device">
        <section className={`service-panel pay-panel pos-terminal is-${phase.name}`} aria-labelledby="pos-title">
          <div className="panel-bar">
            <span><Receipt size={18} aria-hidden="true" /> {t(MERCHANT)}</span>
            <span className={`pos-sim-badge${real ? ' is-real' : ''}`}>{t(real ? (modality === 'face' ? 'Real face recognition' : 'Real palm recognition') : 'Simulated recognition')}</span>
          </div>
          <ol className="pos-steps" aria-label={t('Payment steps')}>
            {STEPS.map((label, i) => (
              <li key={label} className={i < step ? 'is-done' : i === step ? 'is-current' : undefined} aria-current={i === step ? 'step' : undefined}>
                <span>{i < step ? <Check size={12} aria-hidden="true" /> : i + 1}</span>{t(label)}
              </li>
            ))}
          </ol>
          <div className="panel-body" aria-live="polite">
            {offline && <p className="amount-error" role="alert">{t('Backend is not reachable. Start the B1Pay API and try again.')}</p>}
            {intent && <IntentBar intent={intent} onExpire={() => fail('intent_not_open')} />}
            <AnimatePresence mode="wait">
              <motion.div key={phase.name} className="pos-stage" {...anim} transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}>
                {phase.name === 'amount' && (
                  <form onSubmit={charge}>
                    <h2 id="pos-title" className="sr-only">{t('Payment amount')}</h2>
                    <label className="amount-label">{t('Payment amount')}
                      <span className="amount-field">
                        <input inputMode="numeric" value={amount} aria-invalid={Boolean(amountError)} autoComplete="off"
                          onChange={e => { setAmount(e.target.value.replace(/\D/g, '').slice(0, 8)); setAmountError('') }} />
                        <span>₮</span>
                      </span>
                    </label>
                    <p className="pos-amount-preview">{amount ? money(Number(amount)) : '—'}</p>
                    <div className="pos-quick">
                      {QUICK.map(v => <button key={v} type="button" onClick={() => { setAmount(String(v)); setAmountError('') }}>{money(v)}</button>)}
                    </div>
                    <Keypad onKey={press} deleteLabel={t('Delete last digit')} />
                    {amountError && <p className="amount-error" role="alert">{t(amountError)}</p>}
                    {detect === 'manual' ? <ModalityToggle value={modality} onChange={setModality} />
                      : <p className="pos-copy pos-auto-note"><Hand size={15} aria-hidden="true" /><ScanFace size={15} aria-hidden="true" /> {t('The camera will find a palm or a face by itself.')}</p>}
                    <button className="panel-action" type="submit">{t('Charge')}</button>
                  </form>
                )}

                {phase.name === 'scanning' && (
                  <div>
                    <h2 id="pos-title">{t(detecting ? 'Show your palm or face' : modality === 'palm' ? 'Show your open palm to the camera' : 'Look at the camera')}</h2>
                    {detected?.hand && <p className="pos-hand-chip"><Hand size={14} aria-hidden="true" /> {t(detected.hand === 'left' ? 'Left hand' : 'Right hand')} · {t('use the hand you registered')}</p>}
                    {detecting ? (
                      <Detector key={phase.attempt} onDetect={what => found(phase.intent, what)} onUnavailable={detectorUnavailable} />
                    ) : real && !phase.busy && !phase.reason ? (
                      <div className="pos-palmcap">{modality === 'face'
                        ? <FaceCapture key={phase.attempt} needed={2} onDone={samples => void realScan(phase.intent, samples, phase.attempt)} onCancel={reset} />
                        : <PalmCapture key={phase.attempt} needed={2} onDone={samples => void realScan(phase.intent, samples, phase.attempt)} onCancel={reset} />}</div>
                    ) : (
                    <div className={`pos-viewfinder is-${modality}`} data-busy={phase.busy} data-miss={Boolean(phase.reason)}>
                      {real ? null : phase.noCamera || cameraFailed
                        ? <p className="pos-nocam"><CameraOff size={22} aria-hidden="true" />{t('No camera: a placeholder frame is sent (demo only).')}</p>
                        : <video ref={attachVideo} muted playsInline aria-hidden="true" />}
                      <div className="pos-guide" aria-hidden="true">
                        {modality === 'palm' ? <Hand size={56} strokeWidth={1.2} /> : <ScanFace size={56} strokeWidth={1.2} />}
                      </div>
                      {!reduce && <div className="pos-scanline" aria-hidden="true" />}
                      {!reduce && !real && <Landmarks modality={modality} busy={phase.busy} />}
                      {ready && !reduce && (
                        <svg key={phase.attempt} className="pos-hold" viewBox="0 0 40 40" aria-hidden="true">
                          <circle cx="20" cy="20" r="17" style={{ animationDuration: `${HOLD_MS}ms` }} />
                        </svg>
                      )}
                      <p className="pos-vf-status">
                        {phase.busy
                          ? client.mode === 'api' || real ? t('1:N search across {n} enrolled customers…').replace('{n}', String(real ? realGallery || '…' : galleryCount)) : t('Identifying…')
                          : phase.reason ? t(phase.reason) : t('Hold still…')}
                      </p>
                    </div>
                    )}
                    {cameraFailed && cameraState === 'denied' && <p className="amount-error" role="alert">{t('Camera permission was denied. Allow camera access in the browser, or continue without camera.')}</p>}
                    {phase.reason && (
                      <button className="panel-action" onClick={() => rescan(phase.intent, !real && (phase.noCamera || cameraFailed))}>
                        <RotateCcw size={16} /> {t('Scan again')}
                      </button>
                    )}
                    {cameraFailed && !phase.reason && (
                      <button className="panel-action" onClick={() => withoutCamera(phase.intent)}><CameraOff size={15} /> {t('Continue without camera')}</button>
                    )}
                    <div className="pos-scan-foot">
                      {!detecting && <ModalityToggle value={modality} onChange={m => {
                        setModality(m)
                        feedback.prompt(m === 'palm' ? 'place_palm' : 'look_camera', language)
                        const nextReal = isReal(m)
                        if (nextReal) stopCamera()
                        else if (!phase.noCamera && cameraState !== 'on') void startCamera('user')
                        setDetected(prev => prev && { modality: m, hand: m === 'palm' ? prev.hand : undefined })
                        setPhase({ ...phase, busy: false, reason: undefined, attempt: Date.now() })
                      }} />}
                      {!phase.noCamera && !cameraFailed && !real && <button className="panel-link" onClick={() => withoutCamera(phase.intent)}><CameraOff size={15} /> {t('Continue without camera')}</button>}
                      <button className="panel-link" onClick={reset}>{t('Cancel')}</button>
                    </div>
                    <p className="pos-fineprint">{t('One frame is sent to identify you and is not stored.')}</p>
                  </div>
                )}

                {(phase.name === 'matched' || phase.name === 'paying' || phase.name === 'pin') && (
                  <div className="pos-match">
                    <motion.div className="pos-match-card" initial={reduce ? false : { scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                      transition={{ type: 'spring', stiffness: 280, damping: 20 }}>
                      <span className="pos-avatar" aria-hidden="true">{phase.match.customer.slice(0, 1)}</span>
                      <div>
                        <p className="pos-copy">{t('Recognised')}</p>
                        <h2 id="pos-title">{phase.match.customer}</h2>
                        <div className="pos-score" aria-label={`${t('Match score')} ${phase.match.score.toFixed(3)}`}>
                          <motion.span initial={reduce ? false : { width: 0 }} animate={{ width: `${Math.round(phase.match.score * 100)}%` }} transition={{ duration: 0.6 }} />
                        </div>
                        <small>{t('Match score')} {phase.match.score.toFixed(3)}{client.mode === 'api' ? ` · 1:${galleryCount}` : real && realGallery ? ` · 1:${realGallery} · HOG+LR` : ''}</small>
                      </div>
                    </motion.div>
                    <p className="pos-big">{money(phase.intent.amount)}</p>
                    {phase.name === 'pin' ? (
                      <form onSubmit={e => { e.preventDefault(); void pay(phase.intent, phase.match, pin) }}>
                        <p className="pos-copy">{t('This amount needs the wallet PIN.')}</p>
                        <div className="pos-pin-dots" aria-label={t('Wallet PIN')}>
                          {Array.from({ length: 6 }, (_, i) => <span key={i} className={i < pin.length ? 'is-on' : undefined} />)}
                        </div>
                        <input className="sr-only" type="password" inputMode="numeric" autoComplete="off" maxLength={6} aria-label={t('Wallet PIN')}
                          value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))} />
                        <Keypad onKey={k => setPin(p => (k === 'del' ? p.slice(0, -1) : (p + k).slice(0, 6)))} deleteLabel={t('Delete last digit')} noDoubleZero />
                        {phase.reason && <p className="amount-error" role="alert">{t(phase.reason)}</p>}
                        <button className="panel-action" type="submit" disabled={pin.length < 4}>{t('Confirm payment')}</button>
                        <button type="button" className="panel-link" onClick={() => rescan(phase.intent, false)}>{t('Not you? Scan again')}</button>
                      </form>
                    ) : (
                      <p className="pos-processing"><span className="pos-spinner" aria-hidden="true" />{t('Processing payment…')}</p>
                    )}
                  </div>
                )}

                {phase.name === 'success' && (
                  <div className="pos-result is-ok" role="status">
                    <span className="pos-result-wrap">
                      {!reduce && [0, 1, 2].map(i => <span key={i} className="pos-ripple" style={{ animationDelay: `${i * 0.35}s` }} aria-hidden="true" />)}
                      <motion.span className="pos-result-icon" initial={reduce ? false : { scale: 0.3, opacity: 0, rotate: -30 }} animate={{ scale: 1, opacity: 1, rotate: 0 }}
                        transition={{ type: 'spring', stiffness: 320, damping: 16 }}>
                        <svg viewBox="0 0 24 24" width="44" height="44" aria-hidden="true"><path className="pos-check" d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                      </motion.span>
                    </span>
                    <h2 id="pos-title">{t('Payment successful')}</h2>
                    <motion.p className="pos-big" initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>{money(phase.paid.amount)}</motion.p>
                    <motion.dl className="pos-receipt" initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }}>
                      <div><dt>{t('Customer')}</dt><dd>{phase.paid.customer}</dd></div>
                      <div><dt>{t('Method')}</dt><dd>{t(phase.paid.modality === 'palm' ? 'Palm' : 'Face')}</dd></div>
                      <div><dt>{t('Time')}</dt><dd>{format.time(phase.paid.at)}</dd></div>
                      <div><dt>{t('Transaction')}</dt><dd className="pos-mono">{phase.paid.txId.slice(-10)}</dd></div>
                      <div><dt>{t('Balance after payment')}</dt><dd>{money(phase.paid.balance)}</dd></div>
                    </motion.dl>
                    <button className="panel-action" onClick={reset}>{t('New payment')}</button>
                  </div>
                )}

                {phase.name === 'failed' && (
                  <div className="pos-result is-bad" role="alert">
                    <motion.span className="pos-result-icon" initial={reduce ? false : { x: 0 }} animate={reduce ? undefined : { x: [0, -10, 9, -6, 4, 0] }} transition={{ duration: 0.45 }}><X size={40} /></motion.span>
                    <h2 id="pos-title">{t(phase.reason === 'insufficient_balance' ? 'Insufficient balance' : 'Payment failed')}</h2>
                    <p className="pos-copy">{t(phase.reason)}</p>
                    <button className="panel-action" onClick={reset}><RotateCcw size={16} /> {t('Try again')}</button>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </section>
      </div>

      <div className="pos-side">
        <section className="b1pay-card pos-operator" aria-labelledby="pos-operator-title">
          <h2 id="pos-operator-title"><SlidersHorizontal size={18} aria-hidden="true" />{t('Operator · simulation')}</h2>
          {palmBackend && (
            <div className="pos-recog" role="radiogroup" aria-label={t('Recognition')}>
              <button type="button" role="radio" aria-checked={useRealPalm} onClick={() => setUseRealPalm(true)}>{t('Real palm or face (BioOne backend)')}</button>
              <button type="button" role="radio" aria-checked={!useRealPalm} onClick={() => setUseRealPalm(false)}>{t('Simulated')}</button>
            </div>
          )}
          {real
            ? <p className="b1pay-muted">{t('Palm: MediaPipe crops the palm in the browser and the backend searches every B1Pay palm template (HOG+LR, 1:N). Face is still simulated. Balance and history live in this browser (demo money).')}</p>
            : <p className="b1pay-muted">{t('The AI engine is not connected yet, so the team picks who stands in front of the camera. The balance check, debit and history are real on the demo ledger.')}</p>}
          {!real && <label className="pos-subject">{t('Who is paying? (simulation only)')}
            <select value={subject ?? ''} onChange={e => setSubject(e.target.value)}>
              {customers.map(c => <option key={c.id} value={c.id}>{c.display_name} · {money(c.balance)}</option>)}
              <option value="">{t('Unknown person')}</option>
            </select>
          </label>}
        </section>

        <section className="b1pay-card pos-history" aria-labelledby="pos-history-title">
          <h2 id="pos-history-title"><Receipt size={20} aria-hidden="true" />{t('Recent payments at this terminal')}</h2>
          <ul>
            {history.length === 0 && <li className="b1pay-muted">{t('No payments yet.')}</li>}
            <AnimatePresence initial={false}>
              {history.map(row => (
                <motion.li key={row.id} layout={!reduce} initial={reduce ? false : { opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }}>
                  <span className="b1pay-method">{row.modality === 'face' ? <ScanFace size={16} aria-hidden="true" /> : <Hand size={16} aria-hidden="true" />}{row.customer}</span>
                  <strong>{money(row.amount)}</strong>
                  <time dateTime={new Date(row.created_at * 1000).toISOString()}>{format.time(row.created_at)}</time>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </section>
      </div>
    </div>
  )
}

function Keypad({ onKey, deleteLabel, noDoubleZero }: { onKey: (key: string) => void; deleteLabel: string; noDoubleZero?: boolean }) {
  return (
    <div className="pos-keypad">
      {['1', '2', '3', '4', '5', '6', '7', '8', '9', noDoubleZero ? '' : '00', '0'].map((k, i) => (
        k ? <button key={k} type="button" onClick={() => onKey(k)}>{k}</button> : <span key={`blank-${i}`} />
      ))}
      <button type="button" onClick={() => onKey('del')} aria-label={deleteLabel}><Delete size={18} /></button>
    </div>
  )
}

/** Decorative tracking dots over the guide. Not real landmarks: no detector runs in the browser. */
function Landmarks({ modality, busy }: { modality: Modality; busy: boolean }) {
  const points = modality === 'palm'
    ? [[50, 72], [38, 62], [62, 62], [32, 40], [42, 30], [52, 27], [62, 31], [70, 46], [50, 50]]
    : [[42, 42], [58, 42], [50, 52], [44, 62], [56, 62], [50, 66], [36, 50], [64, 50]]
  return (
    <svg className="pos-landmarks" data-busy={busy} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {points.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.1" style={{ animationDelay: `${i * 0.12}s` }} />)}
    </svg>
  )
}

function IntentBar({ intent, onExpire }: { intent: Intent; onExpire: () => void }) {
  const { t } = useB1payLanguage()
  const [left, setLeft] = useState(() => Math.max(0, Math.round(intent.expires_at - Date.now() / 1000)))
  const expire = useRef(onExpire)
  useEffect(() => { expire.current = onExpire })
  useEffect(() => {
    const timer = setInterval(() => {
      const next = Math.max(0, Math.round(intent.expires_at - Date.now() / 1000))
      setLeft(next)
      if (next === 0) { clearInterval(timer); expire.current() }
    }, 1000)
    return () => clearInterval(timer)
  }, [intent.expires_at])
  return (
    <div className="pos-intent">
      <span>{money(intent.amount)}</span>
      <span className={left <= 20 ? 'is-urgent' : undefined}><Timer size={14} aria-hidden="true" />{t('Expires in')} {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>
    </div>
  )
}

function ModalityToggle({ value, onChange }: { value: Modality; onChange: (m: Modality) => void }) {
  const { t } = useB1payLanguage()
  // TODO(ai-engine): route automatically from hand/face detection instead of a manual toggle.
  return (
    <div className="pos-modality" role="radiogroup" aria-label={t('Method')}>
      {(['palm', 'face'] as const).map(m => (
        <button key={m} type="button" role="radio" aria-checked={value === m} onClick={() => onChange(m)}>
          {m === 'palm' ? <Hand size={16} /> : <ScanFace size={16} />} {t(m === 'palm' ? 'Palm' : 'Face')}
        </button>
      ))}
    </div>
  )
}
