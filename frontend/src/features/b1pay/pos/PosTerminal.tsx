import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ArrowRight, Banknote, Check, Delete, Hand, KeyRound, Pencil, Receipt, RotateCcw, ScanFace, X, type LucideIcon } from 'lucide-react'
import { pay } from '../data/pay'
import { usePosMerchants } from '../data/merchants'
import { MerchantGlyph } from '../data/MerchantGlyph'
import { PalmCapture } from '../../account/PalmCapture'
import { FaceCapture } from '../../account/FaceCapture'
import { ApiError, type HistoryRow, type PaySession } from '../data/types'
import { money, useFormat } from '../format'
import { useB1payLanguage } from '../i18n'
import { feedback } from './feedback'
import { categoryLabel } from './labels'
import { MerchantPicker } from './MerchantPicker'
import { PinPad } from './PinPad'
import { RecognitionWave, type WaveMode } from './RecognitionWave'
import './pos.css'

/**
 * B1Pay POS. Payment authorisation (decided on the server, never here):
 *   palm identified (1:N)  AND  face verified (1:1 against that customer)  AND  PIN when the server asks for one
 *   AND  balance sufficient  AND  biometric payment switched on.
 * Below the PIN threshold the payment is taken automatically once palm and face pass; the customer's consent is the
 * "Start payment" press on the review screen. Each phase maps to one server-side payment session status.
 */
type Paid = { amount: number; customer: string; merchant: string; pin: boolean; txId: string; at: number }
type Phase =
  | { name: 'amount' }
  | { name: 'ready' } // the customer reviews merchant and amount and starts the payment
  | { name: 'palm'; session: PaySession; busy: boolean; attempt: number; reason?: string }
  | { name: 'recognized'; session: PaySession } // palm matched: who it is, shown on its own before the face step
  | { name: 'face'; session: PaySession; busy: boolean; attempt: number; reason?: string }
  | { name: 'pin'; session: PaySession; error?: string }
  | { name: 'paying'; session: PaySession }
  | { name: 'success'; paid: Paid }
  | { name: 'failed'; reason: string }

const QUICK = [5_000, 10_000, 20_000, 100_000] // 100,000 is exactly the PIN threshold, so the last chip shows the PIN flow
const IDLE_AFTER_MS = 15_000 // the receipt returns to the amount screen on its own
const RECOGNIZED_MS = 2_200 // how long the recognized customer's name stays before the face step
const COVER_FALLBACK_MS = 1_600 // never wait longer than this for the wave, even if the animation is skipped
// Reasons where the customer can simply try again (image problems or a non-match); everything else ends the payment.
const RETRY = new Set(['poor_quality', 'flat', 'no_face', 'multiple_faces', 'face_too_small', 'too_dark', 'too_bright', 'blurry',
  'invalid_sample', 'unknown_user', 'ambiguous_match', 'face_mismatch', 'network'])
const reasonOf = (e: unknown) => (e instanceof ApiError ? e.reason : 'network')

type Step = { key: string; label: string; icon: LucideIcon }
const STEP = { amount: { key: 'amount', label: 'Amount', icon: Banknote }, palm: { key: 'palm', label: 'Palm', icon: Hand },
  face: { key: 'face', label: 'Face', icon: ScanFace }, pin: { key: 'pin', label: 'PIN', icon: KeyRound }, receipt: { key: 'receipt', label: 'Receipt', icon: Receipt } } as const

export function PosTerminal() {
  const { t, language } = useB1payLanguage()
  const format = useFormat()
  const reduce = useReducedMotion()
  const merchants = usePosMerchants()
  const [picking, setPicking] = useState(false)
  const [phase, setPhase] = useState<Phase>({ name: 'amount' })
  const [amount, setAmount] = useState('')
  const [amountError, setAmountError] = useState('')
  const [history, setHistory] = useState<HistoryRow[]>([])
  const [offline, setOffline] = useState(false)
  const [gallery, setGallery] = useState(0)
  const [wave, setWave] = useState<WaveMode>('off')
  const covered = useRef<(() => void) | null>(null)
  const idemKey = useRef<{ session: string; key: string } | null>(null) // a retry of the same confirm reuses it
  const live = useRef({ language })
  useEffect(() => { live.current = { language } })

  const { config, choice, name: merchantName, category: merchantCategory, merchant } = merchants
  const choiceId = choice?.merchantId
  const refresh = useCallback(() => {
    if (!choiceId) return Promise.resolve()
    return pay.recent({ merchantId: choiceId }).then(rows => { setHistory(rows); setOffline(false) }, () => setOffline(true))
  }, [choiceId])
  useEffect(() => { void refresh() }, [refresh])

  const value = Number(amount)
  const session = 'session' in phase ? phase.session : null
  const busyPayment = phase.name !== 'amount' && phase.name !== 'ready' && phase.name !== 'success' && phase.name !== 'failed'
  const locked = busyPayment // merchant and amount cannot change while a checkout is open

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
    setAmount('')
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

  // Laptop keyboard: digits type the amount, Backspace deletes. Enter continues to the review step.
  useEffect(() => {
    if (picking || !choice || phase.name !== 'amount') return
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (event.metaKey || event.ctrlKey || event.altKey || target?.closest('input, textarea, select, [contenteditable]')) return
      if (/^\d$/.test(event.key)) press(event.key)
      else if (event.key === 'Backspace') press('del')
      else if (event.key === 'Enter' && amount && !target?.closest('button, a')) review() // a focused button handles Enter itself
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  /** Merchant side: the amount is entered, the customer now reviews it. */
  function review(event?: React.FormEvent) {
    event?.preventDefault()
    if (!/^\d+$/.test(amount) || !Number.isSafeInteger(value) || value < 1) return setAmountError('Enter a positive whole amount.')
    if (config && value > config.max_amount) return setAmountError('That amount is above the demo limit.')
    setPhase({ name: 'ready' })
  }

  /** Customer side: starts the checkout on the server (the amount is frozen there) and opens the palm step. */
  async function start() {
    if (!choice) return
    try {
      const created = await pay.createSession(value, choice)
      setOffline(false)
      setPhase({ name: 'palm', session: created, busy: false, attempt: Date.now() })
      feedback.prompt('place_palm', language)
    } catch (e) {
      if (e instanceof ApiError && (e.reason === 'merchant_not_found' || e.reason === 'merchant_name_required')) merchants.clear()
      else setOffline(true)
    }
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

  /** Final step: the server re-checks everything and debits once. Success is announced only after it says paid. */
  const confirm = useCallback(async (current: PaySession, pin?: string) => {
    if (idemKey.current?.session !== current.session_id) idemKey.current = { session: current.session_id, key: crypto.randomUUID() }
    setPhase({ name: 'paying', session: current })
    try {
      const r = await pay.confirm(current.session_id, idemKey.current.key, pin)
      if (r.status === 'failed' && (r.reason === 'pin_incorrect' || r.reason === 'pin_required')) {
        // Wrong or missing PIN keeps the checkout open: the server counts attempts and fails it after the last one.
        feedback.prompt('pin_required', live.current.language)
        const left = r.attempts_left != null ? ` · ${t('Attempts left')}: ${r.attempts_left}` : ''
        return setPhase({ name: 'pin', session: current, error: t(r.reason) + left })
      }
      if (r.status === 'paid') {
        feedback.success(live.current.language)
        setPhase({ name: 'success', paid: { amount: r.amount, customer: r.customer, merchant: r.merchant, pin: r.pin_verified, txId: r.transaction_id, at: Date.now() / 1000 } })
      } else fail(r.reason)
    } catch (e) { fail(reasonOf(e)) }
    finally { void refresh() }
  }, [fail, refresh, t])

  /** Step 2: face 1:1 against the customer the palm identified. Then either a PIN or the automatic payment. */
  const faceDone = useCallback(async (current: PaySession, samples: string[], attempt: number) => {
    feedback.scan()
    setPhase({ name: 'face', session: current, busy: true, attempt })
    setWave('search')
    try {
      const r = await pay.face(current.session_id, samples[0])
      setWave('off')
      if (r.matched) {
        feedback.matched()
        if (r.session.pin_required) {
          feedback.prompt('pin_required', live.current.language)
          return setPhase({ name: 'pin', session: r.session })
        }
        return void confirm(r.session)
      }
      throw new ApiError(200, r.reason)
    } catch (e) {
      setWave('off')
      const reason = reasonOf(e)
      if (!RETRY.has(reason)) return fail(reason)
      feedback.failure(reason, live.current.language)
      setPhase({ name: 'face', session: current, busy: false, attempt, reason })
    }
  }, [fail, confirm])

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

  // Steps follow the server's PIN decision once there is a session, and the PIN threshold before that.
  const needsPin = session ? session.pin_required : Boolean(config && value >= config.pin_threshold)
  const steps: Step[] = [STEP.amount, STEP.palm, STEP.face, ...(needsPin ? [STEP.pin] : []), STEP.receipt]
  const current = ({ amount: 0, ready: 0, palm: 1, recognized: 1, face: 2, pin: 3 } as Record<string, number>)[phase.name] ?? steps.length - 1

  const anim = reduce ? {} : { initial: { opacity: 0, y: 12, scale: 0.985 }, animate: { opacity: 1, y: 0, scale: 1 }, exit: { opacity: 0, y: -12, scale: 0.985 } }
  const showPicker = Boolean(config) && (!choice || picking)
  const shownAmount = phase.name === 'success' ? phase.paid.amount : session?.amount ?? (amount ? value : null)
  const stageKey = showPicker ? 'merchant' : phase.name

  return (
    <div className="pt-wrap">
      <section className={`service-panel pay-panel pos-terminal pt is-${phase.name}`} aria-labelledby="pos-title">
        <div className="pt-top">
          <div className="pt-brand"><span>B1<b>Pay</b></span><small>{t('Demo POS')}</small></div>
          {choice && (
            <div className="pt-merchant">
              <span className="pt-merchant-icon"><MerchantGlyph slug={merchant?.slug} category={merchantCategory} /></span>
              <span className="pt-merchant-name"><strong>{t(merchantName ?? '')}</strong><small>{t(categoryLabel[merchantCategory ?? 'other'])}</small></span>
              {!locked && phase.name !== 'success' && (
                <button type="button" className="pt-ghost" onClick={() => setPicking(p => !p)} aria-pressed={picking}><Pencil size={14} aria-hidden="true" />{t('Change')}</button>
              )}
            </div>
          )}
          <div className="pt-amount" aria-live="polite">
            <small>{t('Payment amount')}</small>
            <strong data-empty={shownAmount == null}>{shownAmount == null ? '0 ₮' : money(shownAmount)}</strong>
          </div>
          <ol className="pt-steps" aria-label={t('Payment steps')}>
            {steps.map((s, i) => {
              const Icon = s.icon
              return (
                <li key={s.key} className={i < current ? 'is-done' : i === current ? 'is-current' : undefined} aria-current={i === current ? 'step' : undefined}>
                  <span>{i < current ? <Check size={14} aria-hidden="true" /> : <Icon size={14} aria-hidden="true" />}</span>
                  <em>{t(s.label)}</em>
                </li>
              )
            })}
          </ol>
        </div>

        <div className="pt-bottom">
          {session?.customer && phase.name !== 'success' && phase.name !== 'failed' && (
            <div className="pt-customer">
              <small>{t('Customer')}</small>
              <strong>{session.customer}</strong>
              <span className="pt-checks"><i className={session.palm_ok ? 'is-ok' : undefined}><Hand size={13} aria-hidden="true" />{t('Palm')}</i>
                <i className={session.face_ok ? 'is-ok' : undefined}><ScanFace size={13} aria-hidden="true" />{t('Face')}</i></span>
            </div>
          )}
          {locked && phase.name !== 'paying' && <button type="button" className="pt-cancel" onClick={reset}><X size={16} aria-hidden="true" />{t('Cancel payment')}</button>}
          {locked && <p className="pt-fine">{t('Payment in progress. The merchant and amount are locked.')}</p>}
          {!locked && <p className="pt-fine">{t('Demo wallet with fictional money. Powered by BioOne.')}</p>}
        </div>

        <div className="pt-stage" aria-live="polite">
          {offline && <p className="pt-error" role="alert">{t('Backend is not reachable. Start the B1Pay API and try again.')}</p>}
          {!config && <p className="pt-muted">{merchants.error ? t('The merchant list could not be loaded. Is the B1Pay API running?') : t('Connecting…')}</p>}
          <AnimatePresence mode="wait">
            <motion.div key={stageKey} className="pt-stage-inner" {...anim} transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}>
              {showPicker && config && (
                <MerchantPicker config={config} current={choice?.merchantId ?? null}
                  onSelect={m => { merchants.select(m); setPicking(false) }} />
              )}

              {!showPicker && choice && phase.name === 'amount' && (
                <form onSubmit={review} className="pt-entry">
                  <h2 id="pos-title" className="sr-only">{t('Payment amount')}</h2>
                  <div className="pt-quick">
                    {QUICK.map(v => <button key={v} type="button" onClick={() => { setAmount(String(v)); setAmountError('') }}>{money(v)}</button>)}
                  </div>
                  <div className="pt-keys">
                    {['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0'].map(k => <button key={k} type="button" onClick={() => press(k)}>{k}</button>)}
                    <button type="button" onClick={() => press('del')} aria-label={t('Delete last digit')}><Delete size={20} /></button>
                  </div>
                  {amountError && <p className="pt-error" role="alert">{t(amountError)}</p>}
                  <button className="pt-primary" type="submit" disabled={!amount || value < 1}>{t('Continue')}<ArrowRight size={18} aria-hidden="true" /></button>
                </form>
              )}

              {!showPicker && phase.name === 'ready' && (
                <div className="pt-ready">
                  <h2 id="pos-title">{t('Review the payment')}</h2>
                  <p className="pt-muted">{t('Check the merchant and amount. Starting the payment turns on the camera.')}</p>
                  <p className="pt-flow"><Hand size={16} aria-hidden="true" />{t('Palm')}<ArrowRight size={14} aria-hidden="true" /><ScanFace size={16} aria-hidden="true" />{t('Face')}
                    {needsPin && <><ArrowRight size={14} aria-hidden="true" /><KeyRound size={16} aria-hidden="true" />PIN</>}</p>
                  <p className="pt-muted">{t(needsPin ? 'Palm, face and PIN are needed for this amount.' : 'The payment is taken automatically once palm and face are verified.')}</p>
                  <button className="pt-primary" onClick={() => void start()}>{t('Start payment')}<ArrowRight size={18} aria-hidden="true" /></button>
                  <button type="button" className="pt-link" onClick={() => setPhase({ name: 'amount' })}>{t('Edit amount')}</button>
                </div>
              )}

              {!showPicker && (phase.name === 'palm' || phase.name === 'face') && (
                <div className="pt-scan">
                  <h2 id="pos-title">{t(phase.name === 'palm' ? 'Show your open palm to the camera' : 'Look at the camera')}</h2>
                  {!phase.busy && !phase.reason ? (
                    <div className="pos-palmcap pt-camera">{phase.name === 'palm'
                      ? <PalmCapture key={phase.attempt} needed={2} onDone={samples => void palmDone(phase.session, samples, phase.attempt)} onCancel={reset} onSignal={onSignal} />
                      : <FaceCapture key={phase.attempt} needed={1} onDone={samples => void faceDone(phase.session, samples, phase.attempt)} onCancel={reset} />}</div>
                  ) : (
                    <div className={`pos-viewfinder pt-camera is-${phase.name}`} data-busy={phase.busy} data-miss={Boolean(phase.reason)}>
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
                    <button className="pt-primary" onClick={() => setPhase({ ...phase, busy: false, reason: undefined, attempt: Date.now() })}>
                      <RotateCcw size={16} /> {t('Scan again')}
                    </button>
                  )}
                  <p className="pt-fine">{t('Camera images are checked in memory and are not stored.')}</p>
                </div>
              )}

              {!showPicker && phase.name === 'recognized' && (
                <div className="pos-recognized" role="status">
                  <span className="pos-recognized-mark" aria-hidden="true"><Check size={34} strokeWidth={2.6} /></span>
                  <p className="pos-recognized-hello">{t('Hello')}</p>
                  <h2 id="pos-title" className="pos-recognized-name">{phase.session.customer}</h2>
                  <p className="pt-muted">{t('Palm recognised')}{gallery ? ` · 1:${gallery}` : ''}</p>
                  <p className="pos-recognized-next">{t('Next: verify your face')}</p>
                </div>
              )}

              {!showPicker && phase.name === 'pin' && (
                <div className="pt-pinstage">
                  <h2 id="pos-title">{t('Enter your PIN')}</h2>
                  <PinPad key={phase.error ?? 'first'} error={phase.error} onSubmit={pin => void confirm(phase.session, pin)} />
                </div>
              )}

              {!showPicker && phase.name === 'paying' && (
                <div className="pt-paying" role="status">
                  <span className="pos-spinner" aria-hidden="true" />
                  <h2 id="pos-title">{t('Processing payment…')}</h2>
                </div>
              )}

              {!showPicker && phase.name === 'success' && (
                <div className="pos-result is-ok pt-result" role="status">
                  <span className="pos-result-wrap">
                    {!reduce && [0, 1, 2].map(i => <span key={i} className="pos-ripple" style={{ animationDelay: `${i * 0.35}s` }} aria-hidden="true" />)}
                    <motion.span className="pos-result-icon" initial={reduce ? false : { scale: 0.3, opacity: 0, rotate: -30 }} animate={{ scale: 1, opacity: 1, rotate: 0 }}
                      transition={{ type: 'spring', stiffness: 320, damping: 16 }}>
                      <svg viewBox="0 0 24 24" width="44" height="44" aria-hidden="true"><path className="pos-check" d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                    </motion.span>
                  </span>
                  <h2 id="pos-title">{t('Payment successful')}</h2>
                  <motion.dl className="pos-receipt" initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
                    <div><dt>{t('Merchant')}</dt><dd>{t(phase.paid.merchant)}</dd></div>
                    <div><dt>{t('Customer')}</dt><dd>{phase.paid.customer}</dd></div>
                    <div><dt>{t('Verification')}</dt><dd>{t(phase.paid.pin ? 'Palm + face + PIN' : 'Palm + face')}</dd></div>
                    <div><dt>{t('Time')}</dt><dd>{format.time(phase.paid.at)}</dd></div>
                    <div><dt>{t('Transaction')}</dt><dd className="pos-mono">{phase.paid.txId.slice(-10)}</dd></div>
                  </motion.dl>
                  <button className="pt-primary" onClick={reset}>{t('New payment')}</button>
                </div>
              )}

              {!showPicker && phase.name === 'failed' && (
                <div className="pos-result is-bad pt-result" role="alert">
                  <motion.span className="pos-result-icon" initial={reduce ? false : { x: 0 }} animate={reduce ? undefined : { x: [0, -10, 9, -6, 4, 0] }} transition={{ duration: 0.45 }}><X size={40} /></motion.span>
                  <h2 id="pos-title">{t(phase.reason === 'insufficient_balance' ? 'Insufficient balance' : 'Payment failed')}</h2>
                  <p className="pt-muted">{t(phase.reason)}</p>
                  <p className="pt-fine">{t('Nothing was charged.')}</p>
                  <button className="pt-primary" onClick={reset}><RotateCcw size={16} /> {t('Try again')}</button>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
        <RecognitionWave mode={wave} onCovered={() => covered.current?.()} />
      </section>

      {choice && (
        <section className="b1pay-card pt-history" aria-labelledby="pos-history-title">
          <h2 id="pos-history-title"><Receipt size={20} aria-hidden="true" />{t('Recent payments at this merchant')}</h2>
          <div className="pth-head" aria-hidden="true"><span>{t('Customer')}</span><span>{t('Amount')} / {t('Time')}</span></div>
          <ul className="pth-list">
            {history.length === 0 && <li className="pth-empty">{t('No payments yet.')}</li>}
            <AnimatePresence initial={false}>
              {history.map(row => (
                <motion.li key={row.id} className="pth-row" layout={!reduce} initial={reduce ? false : { opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
                  <span className="pth-user">
                    <span className="pth-avatar" aria-hidden="true">{row.customer.trim().charAt(0).toUpperCase()}</span>
                    <span><strong>{row.customer}</strong><small>{t('Palm + face')}</small></span>
                  </span>
                  <span className="pth-amount">
                    <strong>{money(row.amount)}</strong>
                    <time dateTime={new Date(row.created_at * 1000).toISOString()}>{format.time(row.created_at)}</time>
                  </span>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </section>
      )}
    </div>
  )
}

