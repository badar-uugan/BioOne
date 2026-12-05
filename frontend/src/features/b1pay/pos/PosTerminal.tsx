import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Check, Delete, Hand, Receipt, RotateCcw, ScanFace, ShieldCheck, Timer, X } from 'lucide-react'
import { pay } from '../data/pay'
import { PalmCapture } from '../../account/PalmCapture'
import { FaceCapture } from '../../account/FaceCapture'
import { ApiError, MERCHANT, type HistoryRow, type PaySession } from '../data/types'
import { money, useFormat } from '../format'
import { useB1payLanguage } from '../i18n'
import { feedback } from './feedback'
import { RecognitionWave, type WaveMode } from './RecognitionWave'

/**
 * B1Pay POS. Payment authorisation (decided on the server, never here):
 *   palm identified (1:N)  AND  face verified (1:1 against that customer)  AND  customer confirmed  AND  balance sufficient.
 * Each state below maps to one server-side payment session status.
 */
type Paid = { amount: number; customer: string; balance: number; txId: string; at: number }
type Phase =
  | { name: 'amount' }
  | { name: 'palm'; session: PaySession; busy: boolean; attempt: number; reason?: string }
  | { name: 'recognized'; session: PaySession } // palm matched: who it is, shown on its own before any payment step
  | { name: 'face'; session: PaySession; busy: boolean; attempt: number; reason?: string }
  | { name: 'confirm'; session: PaySession; pinError?: string }
  | { name: 'paying'; session: PaySession }
  | { name: 'success'; paid: Paid }
  | { name: 'failed'; reason: string }
  | { name: 'cancelled' }

const STEPS = ['Amount', 'Palm', 'Face', 'Confirm', 'Receipt'] as const
const stepOf: Record<Phase['name'], number> = { amount: 0, palm: 1, recognized: 2, face: 2, confirm: 3, paying: 3, success: 4, failed: 4, cancelled: 4 }
const QUICK = [3_500, 8_500, 15_000, 120_000]
const IDLE_AFTER_MS = 15_000 // receipt returns to the amount screen on its own
const RECOGNIZED_MS = 2_200 // how long the recognized customer's name stays before the face step
const COVER_FALLBACK_MS = 1_600 // never wait longer than this for the wave, even if the animation is skipped
// Reasons where the customer can simply try again (image problems or a non-match); everything else ends the payment.
const RETRY = new Set(['poor_quality', 'flat', 'no_face', 'multiple_faces', 'face_too_small', 'too_dark', 'too_bright', 'blurry',
  'invalid_sample', 'unknown_user', 'ambiguous_match', 'face_mismatch', 'network'])
const reasonOf = (e: unknown) => (e instanceof ApiError ? e.reason : 'network')

export function PosTerminal() {
  const { t, language } = useB1payLanguage()
  const format = useFormat()
  const reduce = useReducedMotion()
  const [phase, setPhase] = useState<Phase>({ name: 'amount' })
  const [amount, setAmount] = useState('8500')
  const [amountError, setAmountError] = useState('')
  const [history, setHistory] = useState<HistoryRow[]>([])
  const [offline, setOffline] = useState(false)
  const [gallery, setGallery] = useState(0)
  const [wave, setWave] = useState<WaveMode>('off')
  const covered = useRef<(() => void) | null>(null)
  const idemKey = useRef<{ session: string; key: string } | null>(null) // a retry of the same confirm reuses it
  const live = useRef({ language })
  useEffect(() => { live.current = { language } })

  const refresh = useCallback(() => pay.recent().then(rows => { setHistory(rows); setOffline(false) }, () => setOffline(true)), [])
  useEffect(() => { void refresh() }, [refresh])

  const session = 'session' in phase ? phase.session : null
  const step = stepOf[phase.name]

  const fail = useCallback((reason: string) => {
    feedback.failure(reason, live.current.language)
    setPhase({ name: 'failed', reason })
  }, [])

  const phaseRef = useRef<Phase>(phase)
  useEffect(() => { phaseRef.current = phase })

  const reset = useCallback(() => {
    const prev = phaseRef.current
    if ('session' in prev && prev.name !== 'paying') {
      void pay.cancel(prev.session.session_id).catch(() => {})
      feedback.prompt('cancelled', live.current.language)
    }
    phaseRef.current = { name: 'amount' }
    covered.current?.()
    setWave('off')
    setPhase({ name: 'amount' })
    idemKey.current = null
  }, [])

  const onSignal = useCallback((signal: 'too_far' | 'denied' | 'ready') => {
    if (signal === 'ready') return
    const face = phaseRef.current.name === 'face'
    feedback.prompt(signal === 'denied' ? 'camera_denied' : face ? 'look_camera' : 'too_far', live.current.language)
  }, [])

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
      const created = await pay.createSession(value)
      setOffline(false)
      setPhase({ name: 'palm', session: created, busy: false, attempt: Date.now() })
      feedback.prompt('place_palm', language)
    } catch { setOffline(true) }
  }

  /** Step 1: palm 1:N. The server stores who was identified; nothing is charged. */
  const palmDone = useCallback(async (current: PaySession, samples: string[], attempt: number) => {
    feedback.scan()
    setPhase({ name: 'palm', session: current, busy: true, attempt })
    setWave('search') // keeps rolling until the server answers
    try {
      const r = await pay.palm(current.session_id, samples)
      setGallery(r.gallery_size ?? 0)
      if (r.matched) {
        // Sweep the wave across the terminal, then swap to the recognized state underneath it.
        await new Promise<void>(resolve => {
          const timer = setTimeout(resolve, COVER_FALLBACK_MS)
          covered.current = () => { clearTimeout(timer); covered.current = null; resolve() }
          setWave('cover')
        })
        if (phaseRef.current.name !== 'palm') return // cancelled during the sweep
        feedback.recognized()
        setPhase({ name: 'recognized', session: r.session })
        setWave('off')
        return
      }
      throw new ApiError(200, r.reason)
    } catch (e) {
      setWave('off')
      const reason = reasonOf(e)
      if (!RETRY.has(reason)) return fail(reason)
      feedback.failure(reason, live.current.language)
      setPhase({ name: 'palm', session: current, busy: false, attempt, reason })
    }
  }, [fail])

  /** Step 2: face 1:1 against the customer the palm identified. */
  const faceDone = useCallback(async (current: PaySession, samples: string[], attempt: number) => {
    feedback.scan()
    setPhase({ name: 'face', session: current, busy: true, attempt })
    setWave('search')
    try {
      const r = await pay.face(current.session_id, samples[0])
      setWave('off')
      if (r.matched) {
        feedback.matched()
        feedback.prompt(r.session.pin_required ? 'pin_required' : 'confirm', live.current.language)
        return setPhase({ name: 'confirm', session: r.session })
      }
      throw new ApiError(200, r.reason)
    } catch (e) {
      setWave('off')
      const reason = reasonOf(e)
      if (!RETRY.has(reason)) return fail(reason)
      feedback.failure(reason, live.current.language)
      setPhase({ name: 'face', session: current, busy: false, attempt, reason })
    }
  }, [fail])

  /** Step 3: the customer's explicit approval of the amount. Success is announced only after the server says paid. */
  const confirm = useCallback(async (current: PaySession, pin?: string) => {
    if (idemKey.current?.session !== current.session_id) idemKey.current = { session: current.session_id, key: crypto.randomUUID() }
    setPhase({ name: 'paying', session: current })
    try {
      const r = await pay.confirm(current.session_id, idemKey.current.key, pin)
      if (r.status === 'failed' && (r.reason === 'pin_incorrect' || r.reason === 'pin_required')) {
        // Wrong or missing PIN keeps the checkout open: the server counts attempts and fails it after the last one.
        feedback.prompt('pin_required', live.current.language)
        const left = r.attempts_left != null ? ` ${t('Attempts left')}: ${r.attempts_left}` : ''
        return setPhase({ name: 'confirm', session: current, pinError: t(r.reason) + left })
      }
      if (r.status === 'paid') {
        feedback.success(live.current.language)
        setPhase({ name: 'success', paid: { amount: r.amount, customer: r.customer, balance: r.balance_after, txId: r.transaction_id, at: Date.now() / 1000 } })
      } else fail(r.reason)
    } catch (e) { fail(reasonOf(e)) }
    finally { void refresh() }
  }, [fail, refresh, t])

  // Recognition and payment stay apart: the name shows on its own, then the face check starts.
  useEffect(() => {
    if (phase.name !== 'recognized') return
    const current = phase.session
    const timer = setTimeout(() => {
      feedback.prompt('look_camera', live.current.language)
      setPhase({ name: 'face', session: current, busy: false, attempt: Date.now() })
    }, RECOGNIZED_MS)
    return () => clearTimeout(timer)
  }, [phase])

  // Receipt goes back to idle by itself, like a real terminal.
  useEffect(() => {
    if (phase.name !== 'success') return
    const timer = setTimeout(reset, IDLE_AFTER_MS)
    return () => clearTimeout(timer)
  }, [phase.name, reset])

  const anim = reduce ? {} : { initial: { opacity: 0, y: 12, scale: 0.98 }, animate: { opacity: 1, y: 0, scale: 1 }, exit: { opacity: 0, y: -12, scale: 0.98 } }
  const scanning = phase.name === 'palm' || phase.name === 'face'

  return (
    <div className="pos-grid">
      <div className="pos-device">
        <section className={`service-panel pay-panel pos-terminal is-${phase.name}`} aria-labelledby="pos-title">
          <div className="panel-bar">
            <span><Receipt size={18} aria-hidden="true" /> {t(MERCHANT)}</span>
            <span className="pos-sim-badge is-real">{t('Palm + face · demo wallet')}</span>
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
            {session && phase.name !== 'paying' && <IntentBar session={session} onExpire={() => fail('session_expired')} />}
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
                    <p className="pos-copy pos-auto-note"><Hand size={15} aria-hidden="true" /><ScanFace size={15} aria-hidden="true" /> {t('The customer shows a palm first, then a face, then confirms.')}</p>
                    <button className="panel-action" type="submit">{t('Charge')}</button>
                  </form>
                )}

                {scanning && (
                  <div>
                    <h2 id="pos-title">{t(phase.name === 'palm' ? 'Show your open palm to the camera' : 'Look at the camera')}</h2>
                    {phase.name === 'face' && phase.session.customer && (
                      <p className="pos-hand-chip"><Hand size={14} aria-hidden="true" /> {t('Palm recognised')}: {phase.session.customer} · {t('now verify your face')}</p>
                    )}
                    {!phase.busy && !phase.reason ? (
                      <div className="pos-palmcap">{phase.name === 'palm'
                        ? <PalmCapture key={phase.attempt} needed={2} onDone={samples => void palmDone(phase.session, samples, phase.attempt)} onCancel={reset} onSignal={onSignal} />
                        : <FaceCapture key={phase.attempt} needed={1} onDone={samples => void faceDone(phase.session, samples, phase.attempt)} onCancel={reset} />}</div>
                    ) : (
                      <div className={`pos-viewfinder is-${phase.name}`} data-busy={phase.busy} data-miss={Boolean(phase.reason)}>
                        <div className="pos-guide" aria-hidden="true">{phase.name === 'palm' ? <Hand size={56} strokeWidth={1.2} /> : <ScanFace size={56} strokeWidth={1.2} />}</div>
                        {!reduce && <div className="pos-scanline" aria-hidden="true" />}
                        <p className="pos-vf-status">
                          {phase.busy
                            ? phase.name === 'palm' ? t('1:N palm search across B1Pay customers…') : t('Verifying your face…')
                            : phase.reason ? t(phase.reason) : ''}
                        </p>
                      </div>
                    )}
                    {phase.reason && (
                      <button className="panel-action" onClick={() => setPhase({ ...phase, busy: false, reason: undefined, attempt: Date.now() })}>
                        <RotateCcw size={16} /> {t('Scan again')}
                      </button>
                    )}
                    <div className="pos-scan-foot">
                      <button className="panel-link" onClick={reset}>{t('Cancel')}</button>
                    </div>
                    <p className="pos-fineprint">{t('Camera images are checked in memory and are not stored.')}</p>
                  </div>
                )}

                {phase.name === 'recognized' && (
                  <div className="pos-recognized" role="status">
                    <span className="pos-recognized-mark" aria-hidden="true"><Check size={34} strokeWidth={2.6} /></span>
                    <p className="pos-recognized-hello">{t('Hello')}</p>
                    <h2 id="pos-title" className="pos-recognized-name">{phase.session.customer}</h2>
                    <p className="pos-copy">{t('Palm recognised')}{gallery ? ` · 1:${gallery}` : ''}</p>
                    <p className="pos-recognized-next">{t('Next: verify your face')}</p>
                  </div>
                )}

                {(phase.name === 'confirm' || phase.name === 'paying') && (
                  <div className="pos-match">
                    <div className="pos-match-card">
                      <span className="pos-avatar" aria-hidden="true"><ShieldCheck size={22} /></span>
                      <div>
                        <p className="pos-copy">{t('Identity verified')}</p>
                        <h2 id="pos-title">{phase.session.customer}</h2>
                        <small>{t('Palm')} ✓ · {t('Face')} ✓{gallery ? ` · 1:${gallery}` : ''}</small>
                      </div>
                    </div>
                    <p className="pos-big">{money(phase.session.amount)}</p>
                    {phase.name === 'confirm'
                      ? <>
                        <p className="pos-copy">{t('Check the amount, then confirm. Nothing is charged until you do.')}</p>
                        {phase.session.pin_required
                          ? <PinEntry key={phase.pinError ?? 'first'} error={phase.pinError} onSubmit={pin => void confirm(phase.session, pin)} />
                          : <button className="panel-action" onClick={() => void confirm(phase.session)}>{t('Confirm payment')}</button>}
                        <button type="button" className="panel-link" onClick={reset}>{t('Cancel')}</button>
                      </>
                      : <p className="pos-processing"><span className="pos-spinner" aria-hidden="true" />{t('Processing payment…')}</p>}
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
                      <div><dt>{t('Method')}</dt><dd>{t('Palm + face')}</dd></div>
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
                    <p className="pos-fineprint">{t('Nothing was charged.')}</p>
                    <button className="panel-action" onClick={reset}><RotateCcw size={16} /> {t('Try again')}</button>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
          <RecognitionWave mode={wave} onCovered={() => covered.current?.()} />
        </section>
      </div>

      <div className="pos-side">
        <section className="b1pay-card pos-history" aria-labelledby="pos-history-title">
          <h2 id="pos-history-title"><Receipt size={20} aria-hidden="true" />{t('Recent payments at this terminal')}</h2>
          <ul>
            {history.length === 0 && <li className="b1pay-muted">{t('No payments yet.')}</li>}
            <AnimatePresence initial={false}>
              {history.map(row => (
                <motion.li key={row.id} layout={!reduce} initial={reduce ? false : { opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }}>
                  <span className="b1pay-method"><Hand size={16} aria-hidden="true" /><ScanFace size={16} aria-hidden="true" />{row.customer}</span>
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

function Keypad({ onKey, deleteLabel }: { onKey: (key: string) => void; deleteLabel: string }) {
  return (
    <div className="pos-keypad">
      {['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0'].map(k => <button key={k} type="button" onClick={() => onKey(k)}>{k}</button>)}
      <button type="button" onClick={() => onKey('del')} aria-label={deleteLabel}><Delete size={18} /></button>
    </div>
  )
}

function IntentBar({ session, onExpire }: { session: PaySession; onExpire: () => void }) {
  const { t } = useB1payLanguage()
  const [left, setLeft] = useState(() => Math.max(0, Math.round(session.expires_at - Date.now() / 1000)))
  const expire = useRef(onExpire)
  useEffect(() => { expire.current = onExpire })
  useEffect(() => {
    const timer = setInterval(() => {
      const next = Math.max(0, Math.round(session.expires_at - Date.now() / 1000))
      setLeft(next)
      if (next === 0) { clearInterval(timer); expire.current() }
    }, 1000)
    return () => clearInterval(timer)
  }, [session.expires_at])
  return (
    <div className="pos-intent">
      <span>{money(session.amount)}</span>
      <span className={left <= 20 ? 'is-urgent' : undefined}><Timer size={14} aria-hidden="true" />{t('Expires in')} {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>
    </div>
  )
}

/** Large payments: the customer types the 4-digit wallet PIN they set at registration. Checked only on the server. */
function PinEntry({ error, onSubmit }: { error?: string; onSubmit: (pin: string) => void }) {
  const { t } = useB1payLanguage()
  const [pin, setPin] = useState('')
  return (
    <form className="pos-pin" onSubmit={event => { event.preventDefault(); if (pin.length === 4) onSubmit(pin) }}>
      <label htmlFor="pos-pin-input">{t('Large payment: enter your 4-digit PIN')}</label>
      <input id="pos-pin-input" type="password" inputMode="numeric" autoComplete="off" maxLength={4} autoFocus
        aria-invalid={Boolean(error)} value={pin} onChange={event => setPin(event.target.value.replace(/\D/g, '').slice(0, 4))} />
      {error && <p className="pos-pin-error" role="alert">{error}</p>}
      <button className="panel-action" type="submit" disabled={pin.length !== 4}>{t('Confirm payment')}</button>
    </form>
  )
}
