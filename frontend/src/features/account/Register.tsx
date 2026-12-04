import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Hand, ScanFace, ShieldCheck, TriangleAlert } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { activeProducts } from '../../app/products'
import { useLanguage } from '../../app/language'
import { api } from './api'
import { FaceCapture } from './FaceCapture'
import { PalmCapture } from './PalmCapture'
import { say } from '../b1pay/pos/voice'
import { PasswordInput } from '../../shared/PasswordInput'
import { findUniversity, isValidStudentId, normalizeStudentId, universities } from './universities'
import { refreshB1idSession } from '../b1id/data/auth'
import './register.css'

type Service = 'b1pay' | 'b1id'
type B1idRole = 'teacher' | 'student'
type Step = 'services' | 'details' | 'consent' | 'reauth' | 'palm' | 'face' | 'done'
type VerifyResult = { matched: boolean; score: number; threshold: number }
type Me = { full_name: string; services: string[]; palm_enrolled: boolean; face_enrolled?: boolean }
const registerSteps: Step[] = ['services', 'details', 'consent', 'palm', 'face', 'done']
// /register?enroll=b1id: a signed-in user adds or replaces palm and face templates; no new account.
const enrollSteps: Step[] = ['reauth', 'palm', 'face', 'done']
const stepLabels: Record<Step, string> = { services: 'Services', details: 'Details', consent: 'Consent', reauth: 'Password', palm: 'Palm', face: 'Face', done: 'Done' }

const errorText: Record<string, string> = {
  account_unavailable: 'An account with this email, phone or username already exists. If it is yours, log in instead.',
  bad_credentials: 'The password is not correct.',
  login_required: 'Your sign-in has expired. Log in again.',
  invalid_input: 'Check the form: name, email, phone, username (3–32 letters, digits, _ or .) and a password of at least 8 characters.',
  palm_consent_required: 'Palm consent is required for each selected service.',
  poor_quality: 'The palm images were too dark, flat or blurry. Try again with better light.',
  inconsistent_samples: 'The samples did not look like the same palm. Hold still and try again.',
  face_consent_required: 'Face consent is required for each selected service.',
  face_model_unavailable: 'The face model is not available on the server.',
  palm_model_unavailable: 'The palm model is not available on the server.',
  enrollment_session_expired: 'The enrollment session expired. Start again.',
  enrollment_session_required: 'The enrollment session expired. Start again.',
  too_many_requests: 'Too many attempts. Wait a minute and try again.',
  network: 'The server could not be reached.',
}

// Fictional program list for the B1ID demo. Replace with the real faculty list later.
const programs = ['Computer science', 'Software engineering', 'Applied mathematics', 'Information systems']

const emptyForm = {
  fullName: '', phone: '', email: '', username: '', password: '', confirm: '',
  university: '', studentId: '', program: programs[0],
}
type Form = typeof emptyForm
type Errors = Partial<Record<keyof Form, string>>

function validate(form: Form, services: Service[], role: B1idRole): Errors {
  const e: Errors = {}
  if (form.fullName.trim().length < 2) e.fullName = 'Enter your full name.'
  if (!/^\+?[0-9 ]{8,15}$/.test(form.phone.trim())) e.phone = 'Enter a valid phone number.'
  if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) e.email = 'Enter a valid email.'
  if (!/^[A-Za-z0-9_.]{3,32}$/.test(form.username)) e.username = '3–32 letters, digits, _ or .'
  if (form.password.length < 8) e.password = 'Use at least 8 characters.'
  if (form.confirm !== form.password) e.confirm = 'Passwords do not match.'
  if (services.includes('b1id') && role === 'student') {
    if (!findUniversity(form.university)) e.university = 'Choose your university.'
    else if (!isValidStudentId(form.university, form.studentId)) e.studentId = findUniversity(form.university)!.rule
  }
  return e
}

export function Register() {
  const { t, language } = useLanguage()
  const reduce = useReducedMotion()
  // Voice guidance while enrolling: ask for the camera first, then guide the palm, then the face.
  const voiceLang = language === 'mn' ? 'mn' : 'en'
  const captureVoice = (what: 'palm' | 'face') => (signal: 'too_far' | 'denied' | 'ready') => {
    if (signal === 'ready') say(what === 'palm' ? 'place_palm' : 'look_camera', voiceLang)
    else if (signal === 'too_far') say(what === 'palm' ? 'too_far' : 'look_camera', voiceLang)
    else if (what === 'face') say('camera_denied', voiceLang) // the palm step already asked for camera access
  }
  const [params] = useSearchParams()
  const enrollFor = params.get('enroll') === 'b1id' ? 'b1id' : null
  const steps = enrollFor ? enrollSteps : registerSteps
  const [step, setStep] = useState<Step>(enrollFor ? 'reauth' : 'services')
  // Enrollment mode: who is signed in (undefined while checking, null when not signed in).
  const [me, setMe] = useState<Me | null | undefined>(enrollFor ? undefined : null)
  const [reauthPassword, setReauthPassword] = useState('')
  useEffect(() => { if (step === 'palm') say('camera_denied', voiceLang) }, [step]) // eslint-disable-line react-hooks/exhaustive-deps -- asks for the camera once, when the palm step opens
  const [direction, setDirection] = useState(1)
  const [services, setServices] = useState<Service[]>(() => {
    const s = params.get('service')
    return s === 'b1pay' || s === 'b1id' ? [s] : []
  })
  const [form, setForm] = useState<Form>(emptyForm)
  const [role, setRole] = useState<B1idRole>('student')
  const [touched, setTouched] = useState(false)
  const [blurred, setBlurred] = useState<Partial<Record<keyof Form, boolean>>>({})
  const stepRef = useRef<HTMLDivElement>(null)
  const [consent, setConsent] = useState<Record<Service, boolean>>({ b1pay: false, b1id: false })
  const [userId, setUserId] = useState<string | null>(null)
  const [palmSaved, setPalmSaved] = useState(false)
  const [faceSaved, setFaceSaved] = useState(false)
  const [faceAttempt, setFaceAttempt] = useState(0)
  const [verify, setVerify] = useState<VerifyResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [errorCode, setErrorCode] = useState('')
  const [palmAttempt, setPalmAttempt] = useState(0)
  const [verifyOpen, setVerifyOpen] = useState(false)

  const errors = useMemo(() => validate(form, services, role), [form, services, role])
  const strength = passwordStrength(form.password)

  // Move focus to the new step so keyboard and screen-reader users land at its start.
  useEffect(() => { stepRef.current?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true }) }, [step])
  const index = steps.indexOf(step)
  const fail = (code: string) => { setErrorCode(code); setError(errorText[code] ?? 'Something went wrong. Try again.') }
  const loginPath = enrollFor === 'b1id' || services.includes('b1id') ? '/b1id/login' : '/b1pay/login'

  // Errors sit at the top of the step; bring them into view once the step has animated in.
  useEffect(() => {
    if (!error) return
    const timer = window.setTimeout(() => stepRef.current?.querySelector('.register-error')?.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' }), 360)
    return () => window.clearTimeout(timer)
  }, [error, step, reduce])

  // Enrollment mode needs the cookie session from sign-in.
  useEffect(() => {
    if (!enrollFor) return
    let live = true
    void api<Me & { id: string }>('/api/auth/me').then(response => {
      if (!live) return
      if (!response.ok) return setMe(null)
      setMe(response.data)
      setUserId(response.data.id)
    })
    return () => { live = false }
  }, [enrollFor])

  const go = (next: Step) => {
    setDirection(steps.indexOf(next) > index ? 1 : -1)
    setError(''); setErrorCode('')
    setStep(next)
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
  }
  const set = (key: keyof Form) => (e: { target: { value: string } }) => setForm(f => ({ ...f, [key]: e.target.value }))

  // Creates the BioOne account (core.users + selected services) once consent is given.
  async function createAccount() {
    if (userId) return go('palm') // already created (user came back to this step)
    setBusy(true); setError('')
    const response = await api<{ user_id: string }>('/api/auth/register', {
      full_name: form.fullName.trim(), email: form.email.trim(), phone: form.phone.replace(/\s/g, ''),
      username: form.username, password: form.password, services, palm_consent: true, face_consent: true,
      ...(services.includes('b1id') ? {
        b1id_role: role,
        ...(role === 'student' ? { b1id_student_id: normalizeStudentId(form.studentId), b1id_university: form.university, b1id_program: form.program } : {}),
      } : {}),
    })
    setBusy(false)
    if (!response.ok) {
      // account_unavailable stays on this step with a sign-in link; invalid_input goes back to the form.
      if (response.code === 'invalid_input') { setTouched(true); go('details') }
      fail(response.code)
      return
    }
    setUserId(response.data.user_id)
    go('palm')
  }

  // Enrollment mode: re-enter the password to get a short enrollment cookie (POST /api/auth/enroll-session).
  async function confirmPassword() {
    setBusy(true); setError(''); setErrorCode('')
    const response = await api('/api/auth/enroll-session', { password: reauthPassword })
    setBusy(false)
    if (!response.ok) return fail(response.status === 422 ? 'bad_credentials' : response.code)
    setReauthPassword('')
    go('palm')
  }

  async function finishEnrollment() {
    await refreshB1idSession() // dashboard shows the new palm/face status
    go('done')
  }

  async function enrollPalm(samples: string[]) {
    setBusy(true); setError('')
    const response = await api('/api/biometric/palm/enroll', { samples })
    setBusy(false)
    if (!response.ok) { fail(response.code); setPalmAttempt(a => a + 1); return }
    setPalmSaved(true)
  }

  async function enrollFace(samples: string[]) {
    setBusy(true); setError('')
    const response = await api('/api/biometric/face/enroll', { samples })
    setBusy(false)
    if (!response.ok) {
      setError(response.code === 'poor_quality' ? 'The face images were too dark, flat or blurry. Try again with better light.'
        : response.code === 'inconsistent_samples' ? 'The samples did not look like the same face. Hold still and try again.'
        : errorText[response.code] ?? 'Something went wrong. Try again.')
      setFaceAttempt(a => a + 1)
      return
    }
    setFaceSaved(true)
  }

  async function verifyPalm(samples: string[]) {
    setBusy(true); setError('')
    const response = await api<VerifyResult>('/api/biometric/palm/verify', { sample: samples[0] })
    setBusy(false)
    if (!response.ok) return fail(response.code)
    setVerify(response.data)
  }

  const markBlurred = (key: keyof Form) => setBlurred(b => (b[key] ? b : { ...b, [key]: true }))
  const field = (key: keyof Form, label: string, props: Record<string, unknown> = {}, hint?: string) => {
    const message = touched || blurred[key] ? errors[key] : undefined
    return (
      <label className={`register-field${message ? ' has-error' : ''}`}>
        <span>{t(label)}</span>
        {props.type === 'password'
          ? <PasswordInput name={key} value={form[key]} onChange={set(key)} onBlur={() => markBlurred(key)} aria-invalid={Boolean(message)} {...{ ...props, type: undefined }} />
          : <input name={key} value={form[key]} onChange={set(key)} onBlur={() => markBlurred(key)} aria-invalid={Boolean(message)} {...props} />}
        {message ? <small className="field-error" role="alert">{t(message)}</small> : hint && <small>{t(hint)}</small>}
      </label>
    )
  }
  const back = (to: Step) => <button type="button" className="btn btn-secondary" onClick={() => go(to)}><ArrowLeft size={16} aria-hidden="true" /> {t('Back')}</button>
  const errorBox = error && (
    <p className="register-error" role="alert">
      <TriangleAlert size={16} aria-hidden="true" /> {t(error)}
      {(errorCode === 'account_unavailable' || errorCode === 'login_required') && <> <Link to={loginPath}>{t('Log in')}</Link></>}
    </p>
  )

  let body: ReactNode
  let footer: ReactNode = null

  if (step === 'services') {
    body = <>
      <Heading title="Choose your services" text="One BioOne account. Pick B1Pay, B1ID or both. You can add the other one later." />
      <fieldset className="service-grid">
        <legend className="sr-only">{t('Select services')}</legend>
        {activeProducts.map(({ name, path, summary, icon: Icon }) => {
          const id = path.slice(1) as Service
          const on = services.includes(id)
          return (
            <label className={`service-tile service-${id}${on ? ' is-on' : ''}`} key={path}>
              <input type="checkbox" checked={on} onChange={e => setServices(s => e.target.checked ? [...s, id] : s.filter(x => x !== id))} />
              <span className="service-tile-icon"><Icon aria-hidden="true" /></span>
              <strong>{name}</strong>
              <small>{t(summary)}</small>
              <span className="service-tile-fields">{t(id === 'b1pay' ? 'Adds: demo wallet' : 'Adds: student ID, program')}</span>
              <span className="service-tile-check" aria-hidden="true"><Check size={14} strokeWidth={3} /></span>
            </label>
          )
        })}
      </fieldset>
    </>
    footer = <button type="button" className="btn btn-primary" disabled={!services.length} onClick={() => go('details')}>{t('Continue')} <ArrowRight size={16} aria-hidden="true" /></button>
  } else if (step === 'details') {
    body = <>
      <Heading title="Your details" text="Shared details are asked only once, even if you chose both services." />
      {errorBox}
      <div className="form-section">
        <h3>{t('BioOne account')}</h3>
        {field('fullName', 'Full name', { autoComplete: 'name' })}
        <div className="form-row">
          {field('phone', 'Phone', { type: 'tel', inputMode: 'tel', autoComplete: 'tel', placeholder: '+976 9911 2233' })}
          {field('email', 'Email', { type: 'email', inputMode: 'email', autoComplete: 'email', spellCheck: false })}
        </div>
        {field('username', 'Username', { autoComplete: 'username', autoCapitalize: 'none', spellCheck: false }, '3–32 letters, digits, _ or .')}
        <div className="form-row">
          {field('password', 'Password', { type: 'password', autoComplete: 'new-password' }, 'At least 8 characters.')}
          {field('confirm', 'Confirm password', { type: 'password', autoComplete: 'new-password' })}
        </div>
        {form.password && (
          <div className={`pw-meter level-${strength.level}`} role="status">
            <span className="pw-meter-bar" aria-hidden="true"><i /><i /><i /></span>
            <small>{t('Password strength')}: <strong>{t(strength.label)}</strong></small>
          </div>
        )}
      </div>
      <AnimatePresence initial={false}>
        {services.includes('b1pay') && (
          <motion.div key="b1pay" className="form-section form-b1pay" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <h3>B1Pay <span>{t('Wallet')}</span></h3>
            <p className="form-note">{t('A demo wallet with fictional money is created. Payments need your palm, your face and your confirmation at the POS.')}</p>
          </motion.div>
        )}
        {services.includes('b1id') && (
          <motion.div key="b1id" className="form-section form-b1id" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <h3>B1ID <span>{t(role === 'teacher' ? 'Teacher' : 'Student')}</span></h3>
            <div className="role-picker" role="radiogroup" aria-label={t('I am a')}>
              {(['student', 'teacher'] as const).map(r => (
                <button key={r} type="button" role="radio" aria-checked={role === r} className={role === r ? 'is-on' : undefined} onClick={() => setRole(r)}>
                  {t(r === 'student' ? 'Student' : 'Teacher')}
                  <small>{t(r === 'student' ? 'Join classes and check in with your palm or face.' : 'Create classes and take attendance with the camera.')}</small>
                </button>
              ))}
            </div>
            {role === 'student' && <>
            <label className={`register-field${touched && errors.university ? ' has-error' : ''}`}>
              {t('University')}
              <select name="university" value={form.university} aria-invalid={Boolean(touched && errors.university)}
                onChange={e => setForm(f => ({ ...f, university: e.target.value }))}>
                <option value="" disabled>{t('Choose your university')}</option>
                {universities.map(u => <option key={u.id} value={u.id}>{u.short} · {u.name}</option>)}
              </select>
              {touched && errors.university && <small className="field-error">{t(errors.university)}</small>}
            </label>
            <div className="form-row">
              {field('studentId', 'Student ID', {
                autoComplete: 'off', autoCapitalize: 'characters', disabled: !form.university,
                placeholder: findUniversity(form.university)?.example ?? '',
              }, findUniversity(form.university)?.rule ?? 'Choose your university first.')}
              <label className="register-field">
                {t('Program')}
                <select value={form.program} onChange={set('program')}>
                  {programs.map(p => <option key={p} value={p}>{t(p)}</option>)}
                </select>
              </label>
            </div>
            </>}
          </motion.div>
        )}
      </AnimatePresence>
    </>
    footer = <>
      {back('services')}
      <button type="button" className="btn btn-primary" onClick={() => {
          setTouched(true)
          const first = Object.keys(errors)[0]
          if (!first) return go('consent')
          stepRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus()
        }}>
        {t('Continue')} <ArrowRight size={16} aria-hidden="true" />
      </button>
    </>
  } else if (step === 'consent') {
    body = <>
      <Heading title="Biometric consent" text="Next you will register your palm and face with the camera. Only a mathematical template is stored, never the photos." />
      {errorBox}
      <div className="consent-list">
        {services.map(s => (
          <label key={s} className={`consent-card${consent[s] ? ' is-on' : ''}`}>
            <input type="checkbox" checked={consent[s]} onChange={e => setConsent(c => ({ ...c, [s]: e.target.checked }))} />
            <span>
              <strong>{s === 'b1pay' ? 'B1Pay' : 'B1ID'}</strong>
              <small>{t(s === 'b1pay'
                ? 'I allow B1Pay to use my palm and face templates to find my account at the POS (1:N). A match alone never moves money.'
                : 'I allow B1ID to use my palm and face templates to record my class attendance.')}</small>
            </span>
          </label>
        ))}
      </div>
      <ul className="consent-facts">
        <li><ShieldCheck size={16} aria-hidden="true" /> {t('Photos are discarded after the template is made.')}</li>
        <li><ShieldCheck size={16} aria-hidden="true" /> {t('Templates are used only by the services you allowed.')}</li>
        <li><ShieldCheck size={16} aria-hidden="true" /> {t('You can withdraw consent later.')}</li>
      </ul>
    </>
    footer = <>
      {back('details')}
      <button type="button" className="btn btn-primary" disabled={busy || !services.every(s => consent[s])} onClick={() => void createAccount()}>
        {t(busy ? 'Creating…' : 'Create account and continue')} <ArrowRight size={16} aria-hidden="true" />
      </button>
    </>
  } else if (step === 'reauth') {
    if (me === undefined) body = <p className="register-wait">{t('Checking…')}</p>
    else if (me === null) {
      body = <>
        <Heading title="Log in first" text="Palm and face registration is for a signed-in BioOne account. Log in with your email or username and password, then come back here." />
        <p className="register-error" role="alert"><TriangleAlert size={16} aria-hidden="true" /> {t('You are not signed in, or this is a demo account.')}</p>
      </>
      footer = <>
        <span />
        <Link className="btn btn-primary" to={loginPath}>{t('Log in')} <ArrowRight size={16} aria-hidden="true" /></Link>
      </>
    } else {
      body = <>
        <Heading title="Register palm and face" text="Confirm your password, then show your palm and your face to the camera. Your new templates replace the old ones." />
        {errorBox}
        <p className="form-note">{t('Signed in as')} <strong>{me.full_name}</strong> · {t('Palm')}: {t(me.palm_enrolled ? 'Enrolled' : 'Not enrolled')} · {t('Face')}: {t(me.face_enrolled ? 'Enrolled' : 'Not enrolled')}</p>
        <form id="reauth-form" onSubmit={e => { e.preventDefault(); if (reauthPassword) void confirmPassword() }}>
          <label className="register-field">
            <span>{t('Password')}</span>
            <PasswordInput name="reauth" value={reauthPassword} onChange={e => setReauthPassword(e.target.value)} autoComplete="current-password" autoFocus />
          </label>
        </form>
      </>
      footer = <>
        <Link className="btn btn-secondary" to="/b1id/dashboard"><ArrowLeft size={16} aria-hidden="true" /> {t('Back')}</Link>
        <button type="submit" form="reauth-form" className="btn btn-primary" disabled={busy || !reauthPassword}>
          {t(busy ? 'Checking…' : 'Continue')} <ArrowRight size={16} aria-hidden="true" />
        </button>
      </>
    }
  } else if (step === 'palm') {
    body = <>
      <Heading title="Register your palm" text="Step 1 of 2. Show your open palm in three positions: centre, closer, farther. It takes about 20 seconds." />
      {palmSaved
        ? <SavedCard icon={<Hand size={22} aria-hidden="true" />} text="Palm template saved" />
        : busy ? <p className="register-wait">{t('Saving…')}</p>
          : <PalmCapture key={palmAttempt} needed={9} stages={3} onDone={samples => void enrollPalm(samples)} onCancel={() => setPalmAttempt(a => a + 1)} onSignal={captureVoice('palm')} />}
      {errorBox}
    </>
    footer = <>
      <span />
      <button type="button" className="btn btn-primary" disabled={!palmSaved} onClick={() => go('face')}>{t('Continue')} <ArrowRight size={16} aria-hidden="true" /></button>
    </>
  } else if (step === 'face') {
    body = <>
      <Heading title="Register your face" text="Step 2 of 2. Face works as a second option when your hands are busy." />
      {faceSaved
        ? <SavedCard icon={<ScanFace size={22} aria-hidden="true" />} text="Face template saved" />
        : busy ? <p className="register-wait">{t('Saving…')}</p>
          : <FaceCapture key={faceAttempt} needed={5} onDone={samples => void enrollFace(samples)} onCancel={() => setFaceAttempt(a => a + 1)} onSignal={captureVoice('face')} />}
      {errorBox}
    </>
    footer = <>
      {back('palm')}
      <button type="button" className="btn btn-primary" disabled={!faceSaved} onClick={() => void (enrollFor ? finishEnrollment() : go('done'))}>{t('Finish')} <ArrowRight size={16} aria-hidden="true" /></button>
    </>
  } else if (enrollFor) {
    body = <div className="register-done" role="status">
      <motion.div className="done-mark" initial={reduce ? false : { scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 16 }}>
        <CheckCircle2 size={48} aria-hidden="true" />
      </motion.div>
      <h1>{t('Palm and face registered')}</h1>
      <ul className="done-summary">
        <li><Hand size={15} aria-hidden="true" /> {t('Palm')}: {t('saved on the server')}</li>
        <li><ScanFace size={15} aria-hidden="true" /> {t('Face')}: {t('saved on the server')}</li>
      </ul>
      <div className="done-actions">
        <Link className="btn btn-primary" to="/b1id/dashboard">{t('Back to B1ID')} <ArrowRight size={16} aria-hidden="true" /></Link>
      </div>
    </div>
  } else {
    const names = services.map(s => (s === 'b1pay' ? 'B1Pay' : 'B1ID')).join(', ')
    body = <div className="register-done" role="status">
      <motion.div className="done-mark" initial={reduce ? false : { scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 16 }}>
        <CheckCircle2 size={48} aria-hidden="true" />
      </motion.div>
      <h1>{t('Account created')}</h1>
      <p>{t('Welcome, {name}.').replace('{name}', form.fullName.trim().split(/\s+/)[0])}</p>
      <ul className="done-summary">
        <li><Check size={15} aria-hidden="true" /> {t('Services')}: {names}</li>
        <li><Hand size={15} aria-hidden="true" /> {t('Palm')}: {t('saved on the server')}</li>
        <li><ScanFace size={15} aria-hidden="true" /> {t('Face')}: {t('saved on the server')}</li>
      </ul>
      {verify
        ? <div className={`verify ${verify.matched ? 'ok' : 'bad'}`}>
            <strong>{verify.matched ? t('Palm recognized') : t('Palm not recognized')}</strong>
            <small>HOG + cosine {verify.score.toFixed(3)} (≥ {verify.threshold.toFixed(3)})</small>
            <small>{t('Experimental: thresholds were calibrated on Tongji ROI images, not webcam captures, so webcam results can be unreliable.')}</small>
          </div>
        : <details className="done-verify" open={verifyOpen} onToggle={e => setVerifyOpen(e.currentTarget.open)}>
            <summary>{t('Check your palm')}</summary>
            {/* Mounted only while open, so the camera does not start on its own. */}
            {verifyOpen && (busy ? <p>{t('Checking…')}</p> : <PalmCapture needed={1} onDone={samples => void verifyPalm(samples)} onCancel={() => setVerifyOpen(false)} />)}
          </details>}
      {errorBox}
      <div className="done-actions">
        {services.includes('b1pay') && <Link className="btn btn-primary" to="/b1pay">{t('Open B1Pay')} <ArrowRight size={16} aria-hidden="true" /></Link>}
        {services.includes('b1id') && <Link className={`btn ${services.includes('b1pay') ? 'btn-secondary' : 'btn-primary'}`} to="/b1id">{t('Open B1ID')} <ArrowRight size={16} aria-hidden="true" /></Link>}
        <Link className="btn btn-secondary" to="/">{t('Back to BioOne')}</Link>
      </div>
    </div>
  }

  return (
    <section className="registration container">
      <div className="registration-card">
        {step !== 'done' && <Progress steps={steps} current={index} />}
        {step !== 'done' && <p className="register-count">{t('Step')} {index + 1} / {steps.length - 1} · {t(stepLabels[step])}</p>}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={step}
            initial={reduce ? { opacity: 0 } : { opacity: 0, x: 28 * direction }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, x: -28 * direction }}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            className="register-step"
            ref={stepRef}
          >
            {body}
          </motion.div>
        </AnimatePresence>
        {footer && <div className="register-footer">{footer}</div>}
        {step === 'services' && <p className="register-signin">{t('Already have an account?')} <Link to={`/${services[0] ?? 'b1pay'}/login`}>{t('Log in')}</Link></p>}
      </div>
    </section>
  )
}

function Progress({ steps, current }: { steps: Step[]; current: number }) {
  const { t } = useLanguage()
  return (
    <ol className="register-progress" aria-label={t('Registration steps')}>
      {steps.slice(0, -1).map((s, i) => (
        <li key={s} className={i < current ? 'is-done' : i === current ? 'is-current' : ''} aria-current={i === current ? 'step' : undefined}>
          <span className="dot">{i < current ? <Check size={12} strokeWidth={3} aria-hidden="true" /> : i + 1}</span>
          <span className="label">{t(stepLabels[s])}</span>
        </li>
      ))}
    </ol>
  )
}

function passwordStrength(pw: string): { level: 1 | 2 | 3; label: string } {
  let score = 0
  if (pw.length >= 8) score++
  if (pw.length >= 12) score++
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++
  if (/\d/.test(pw)) score++
  if (/[^A-Za-z0-9]/.test(pw)) score++
  return score <= 2 ? { level: 1, label: 'Weak' } : score <= 3 ? { level: 2, label: 'Fair' } : { level: 3, label: 'Strong' }
}

function Heading({ title, text }: { title: string; text: string }) {
  const { t } = useLanguage()
  return <header className="register-heading"><h1 tabIndex={-1}>{t(title)}</h1><p>{t(text)}</p></header>
}

function SavedCard({ icon, text }: { icon: ReactNode; text: string }) {
  const { t } = useLanguage()
  return (
    <motion.div className="saved-card" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}>
      <span>{icon}</span><strong>{t(text)}</strong><CheckCircle2 size={22} aria-hidden="true" />
    </motion.div>
  )
}
