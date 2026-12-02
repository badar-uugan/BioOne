import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Camera, CameraOff, Check, Delete, Hand, Receipt, RotateCcw, ScanFace, Timer, X } from 'lucide-react'
import { usePayClient } from '../data/client'
import { ApiError, MERCHANT, type Customer, type HistoryRow, type Intent, type Modality, type PayClient } from '../data/types'
import { money, useFormat } from '../format'
import { useB1payLanguage } from '../i18n'
import { feedback } from './feedback'
import { placeholderFrame } from './placeholderFrame'
import { useCamera } from './useCamera'

type Match = { customer: string; score: number; token: string; pinRequired: boolean }
type Paid = { amount: number; customer: string; balance: number; txId: string; at: number; modality: Modality }
type Phase =
  | { name: 'amount' }
  | { name: 'consent'; intent: Intent }
  | { name: 'scanning'; intent: Intent; busy: boolean; noCamera: boolean; reason?: string }
  | { name: 'review'; intent: Intent; match: Match; reason?: string }
  | { name: 'paying'; intent: Intent; match: Match }
  | { name: 'success'; paid: Paid }
  | { name: 'failed'; reason: string }

const STEPS = ['Amount', 'Scan', 'Confirm', 'Receipt'] as const
const stepOf: Record<Phase['name'], number> = { amount: 0, consent: 1, scanning: 1, review: 2, paying: 2, success: 3, failed: 3 }
const QUICK = [3_500, 8_500, 15_000, 120_000]
const reasonOf = (e: unknown) => (e instanceof ApiError ? e.reason : 'network')

export function PosTerminal() {
  const client = usePayClient()
  if (!client) return <TerminalShell><p className="pos-copy">…</p></TerminalShell>
  return <Terminal client={client} />
}

function TerminalShell({ children }: { children: React.ReactNode }) {
  const { t } = useB1payLanguage()
  return (
    <section className="service-panel pay-panel pos-terminal" aria-labelledby="pos-title">
      <div className="panel-bar"><span>{t('B1Pay POS · demo terminal')}</span><span className="pos-sim-badge">{t('Simulated recognition')}</span></div>
      <div className="panel-body">{children}</div>
    </section>
  )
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
  const idemKey = useRef<{ token: string; key: string } | null>(null) // retries reuse it; a new scan gets a new one

  const refresh = useCallback(() =>
    Promise.all([client.terminalHistory(), client.customers()]).then(
      ([h, c]) => { setHistory(h); setCustomers(c); setSubject(prev => prev ?? c[0]?.id ?? ''); setOffline(false) },
      () => setOffline(true),
    ), [client])
  useEffect(() => { void refresh() }, [refresh])

  const intent = 'intent' in phase ? phase.intent : null
  const step = stepOf[phase.name]

  function fail(reason: string) {
    stopCamera()
    feedback.failure(language)
    setPhase({ name: 'failed', reason })
  }

  function reset() {
    stopCamera()
    if (intent && phase.name !== 'paying') void client.cancel(intent.intent_id).catch(() => {})
    idemKey.current = null
    setPin('')
    setPhase({ name: 'amount' })
  }

  function press(key: string) {
    setAmountError('')
    setAmount(prev => {
      if (key === 'del') return prev.slice(0, -1)
      if (key === 'clear') return ''
      const next = (prev === '0' ? '' : prev) + key
      return next.length > 8 ? prev : next
    })
  }

  async function charge(event: React.FormEvent) {
    event.preventDefault()
    const value = Number(amount)
    if (!/^\d+$/.test(amount) || !Number.isSafeInteger(value) || value < 1) return setAmountError('Enter a positive whole amount.')
    try { setPhase({ name: 'consent', intent: await client.createIntent(value) }) }
    catch { setOffline(true) }
  }

  async function startScan(current: Intent, noCamera = false) {
    setPhase({ name: 'scanning', intent: current, busy: false, noCamera })
    if (!noCamera) await startCamera('user')
  }

  async function scan(current: Intent, noCamera: boolean) {
    const frame = noCamera ? await placeholderFrame() : await capture()
    if (!frame) return
    feedback.scan()
    setPhase({ name: 'scanning', intent: current, busy: true, noCamera })
    try {
      const r = await client.identify(current.intent_id, frame, modality, subject || null)
      if (!r.matched) {
        if (r.reason === 'intent_not_open' || r.reason === 'too_many_attempts') return fail(r.reason)
        return setPhase({ name: 'scanning', intent: current, busy: false, noCamera, reason: r.reason })
      }
      stopCamera() // stop capturing as soon as there is a candidate
      feedback.matched()
      setPhase({ name: 'review', intent: current, match: { customer: r.customer, score: r.score, token: r.identify_token, pinRequired: r.pin_required } })
    } catch (e) {
      const reason = reasonOf(e)
      if (reason === 'intent_not_open' || reason === 'too_many_attempts') return fail(reason)
      setPhase({ name: 'scanning', intent: current, busy: false, noCamera, reason })
    }
  }

  async function pay(current: Intent, match: Match) {
    if (idemKey.current?.token !== match.token) idemKey.current = { token: match.token, key: crypto.randomUUID() }
    setPhase({ name: 'paying', intent: current, match })
    try {
      const r = await client.confirm(current.intent_id, match.token, idemKey.current.key, pin)
      if (r.status === 'paid') {
        feedback.success(language) // only after the server (or demo ledger) says paid
        setPhase({ name: 'success', paid: { amount: r.amount, customer: r.customer, balance: r.balance_after, txId: r.transaction_id, at: Date.now() / 1000, modality } })
      } else if (r.reason === 'pin_required') {
        idemKey.current = null // a different PIN is a different request
        setPhase({ name: 'review', intent: current, match, reason: r.reason })
      } else fail(r.reason)
    } catch (e) { fail(reasonOf(e)) }
    finally { setPin(''); void refresh() }
  }

  const anim = reduce ? {} : { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -10 } }

  return (
    <div className="pos-grid">
      <section className="service-panel pay-panel pos-terminal" aria-labelledby="pos-title">
        <div className="panel-bar">
          <span><Receipt size={18} aria-hidden="true" /> {t(MERCHANT)}</span>
          <span className="pos-sim-badge">{t('Simulated recognition')}</span>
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
            <motion.div key={phase.name} className="pos-stage" {...anim} transition={{ duration: 0.22 }}>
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
                  <div className="pos-keypad">
                    {['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0'].map(k => (
                      <button key={k} type="button" onClick={() => press(k)}>{k}</button>
                    ))}
                    <button type="button" onClick={() => press('del')} aria-label={t('Delete last digit')}><Delete size={18} /></button>
                  </div>
                  {amountError && <p className="amount-error" role="alert">{t(amountError)}</p>}
                  <button className="panel-action" type="submit">{t('Charge')}</button>
                </form>
              )}

              {phase.name === 'consent' && (
                <div>
                  <h2 id="pos-title">{t('Pay with palm or face')}</h2>
                  <p className="pos-copy">{t('The camera turns on only after you press Start. One frame is sent to identify you and is not stored. Nothing is charged until you confirm the amount.')}</p>
                  <ModalityToggle value={modality} onChange={setModality} />
                  <button className="panel-action" onClick={() => startScan(phase.intent)}><Camera size={16} /> {t('Start camera')}</button>
                  <button className="panel-link" onClick={() => startScan(phase.intent, true)}><CameraOff size={15} /> {t('Continue without camera')}</button>
                  <button className="panel-link" onClick={reset}>{t('Cancel')}</button>
                </div>
              )}

              {phase.name === 'scanning' && (
                <div>
                  <h2 id="pos-title">{t(modality === 'palm' ? 'Show your open palm to the camera' : 'Look at the camera')}</h2>
                  <div className={`pos-viewfinder is-${modality}`} data-busy={phase.busy}>
                    {phase.noCamera
                      ? <p className="pos-nocam"><CameraOff size={22} aria-hidden="true" />{t('No camera: a placeholder frame is sent (demo only).')}</p>
                      : <video ref={attachVideo} muted playsInline aria-hidden="true" />}
                    <div className="pos-guide" aria-hidden="true" />
                    {!reduce && <div className="pos-scanline" aria-hidden="true" />}
                  </div>
                  {!phase.noCamera && cameraState === 'denied' && <p className="amount-error" role="alert">{t('Camera permission was denied. Allow camera access in the browser, or continue without camera.')}</p>}
                  {!phase.noCamera && cameraState === 'unavailable' && <p className="amount-error" role="alert">{t('No camera is available on this device.')}</p>}
                  {phase.reason && <p className="amount-error" role="alert">{t(phase.reason)}</p>}
                  <div className="pos-controls">
                    <ModalityToggle value={modality} onChange={setModality} />
                    <label className="pos-subject">{t('Who is paying? (simulation only)')}
                      <select value={subject ?? ''} onChange={e => setSubject(e.target.value)}>
                        {customers.map(c => <option key={c.id} value={c.id}>{c.display_name} · {money(c.balance)}</option>)}
                        <option value="">{t('Unknown person')}</option>
                      </select>
                    </label>
                  </div>
                  <button className="panel-action" disabled={phase.busy || (!phase.noCamera && cameraState !== 'on')} onClick={() => scan(phase.intent, phase.noCamera)}>
                    {phase.busy ? t('Identifying…') : <>{modality === 'palm' ? <Hand size={16} /> : <ScanFace size={16} />} {t('Scan')}</>}
                  </button>
                  {!phase.noCamera && cameraState !== 'on' && cameraState !== 'starting' && (
                    <button className="panel-link" onClick={() => startScan(phase.intent, true)}><CameraOff size={15} /> {t('Continue without camera')}</button>
                  )}
                  <button className="panel-link" onClick={reset}>{t('Cancel')}</button>
                </div>
              )}

              {(phase.name === 'review' || phase.name === 'paying') && (
                <form onSubmit={e => { e.preventDefault(); if (phase.name === 'review') void pay(phase.intent, phase.match) }}>
                  <p className="pos-copy">{t('Amount')}</p>
                  <h2 id="pos-title" className="pos-big">{money(phase.intent.amount)}</h2>
                  <dl className="pos-facts">
                    <div><dt>{t('Customer')}</dt><dd>{phase.match.customer}</dd></div>
                    <div><dt>{t('Match score')}</dt><dd>{phase.match.score.toFixed(3)}</dd></div>
                  </dl>
                  {phase.match.pinRequired && (
                    <label className="amount-label">{t('This amount needs the wallet PIN.')}
                      <span className="amount-field pos-pin"><input type="password" inputMode="numeric" autoComplete="off" maxLength={6}
                        aria-label={t('Wallet PIN')} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))} /></span>
                    </label>
                  )}
                  {phase.name === 'review' && phase.reason && <p className="amount-error" role="alert">{t(phase.reason)}</p>}
                  <button className="panel-action" type="submit" disabled={phase.name === 'paying' || (phase.match.pinRequired && pin.length < 4)}>
                    {phase.name === 'paying' ? t('Processing payment…') : t('Confirm payment')}
                  </button>
                  {phase.name === 'review' && <button type="button" className="panel-link" onClick={() => startScan(phase.intent)}>{t('Not you? Scan again')}</button>}
                </form>
              )}

              {phase.name === 'success' && (
                <div className="pos-result is-ok" role="status">
                  <motion.span className="pos-result-icon" initial={reduce ? false : { scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 320, damping: 18 }}><Check size={40} /></motion.span>
                  <h2 id="pos-title">{t('Payment successful')}</h2>
                  <p className="pos-big">{money(phase.paid.amount)}</p>
                  <dl className="pos-receipt">
                    <div><dt>{t('Customer')}</dt><dd>{phase.paid.customer}</dd></div>
                    <div><dt>{t('Method')}</dt><dd>{t(phase.paid.modality === 'palm' ? 'Palm' : 'Face')}</dd></div>
                    <div><dt>{t('Time')}</dt><dd>{format.time(phase.paid.at)}</dd></div>
                    <div><dt>{t('Transaction')}</dt><dd className="pos-mono">{phase.paid.txId.slice(-10)}</dd></div>
                    <div><dt>{t('Balance after payment')}</dt><dd>{money(phase.paid.balance)}</dd></div>
                  </dl>
                  <button className="panel-action" onClick={reset}>{t('New payment')}</button>
                </div>
              )}

              {phase.name === 'failed' && (
                <div className="pos-result is-bad" role="alert">
                  <motion.span className="pos-result-icon" initial={reduce ? false : { x: -8 }} animate={{ x: [8, -6, 4, 0] }}><X size={40} /></motion.span>
                  <h2 id="pos-title">{t('Payment failed')}</h2>
                  <p className="pos-copy">{t(phase.reason)}</p>
                  <button className="panel-action" onClick={reset}><RotateCcw size={16} /> {t('Try again')}</button>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </section>

      <section className="b1pay-card pos-history" aria-labelledby="pos-history-title">
        <h2 id="pos-history-title"><Receipt size={20} aria-hidden="true" />{t('Recent payments at this terminal')}</h2>
        <ul>
          {history.length === 0 && <li className="b1pay-muted">{t('No payments yet.')}</li>}
          {history.map(row => (
            <li key={row.id}>
              <span className="b1pay-method">{row.modality === 'face' ? <ScanFace size={16} aria-hidden="true" /> : <Hand size={16} aria-hidden="true" />}{row.customer}</span>
              <strong>{money(row.amount)}</strong>
              <time dateTime={new Date(row.created_at * 1000).toISOString()}>{format.time(row.created_at)}</time>
            </li>
          ))}
        </ul>
      </section>
    </div>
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
    <div className="pos-modality" role="radiogroup">
      {(['palm', 'face'] as const).map(m => (
        <button key={m} type="button" role="radio" aria-checked={value === m} onClick={() => onChange(m)}>
          {m === 'palm' ? <Hand size={16} /> : <ScanFace size={16} />} {t(m === 'palm' ? 'Palm' : 'Face')}
        </button>
      ))}
    </div>
  )
}
