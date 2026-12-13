import { SiteBackdrop } from '../../shared/SiteBackdrop'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ArrowLeft, ArrowRight, Check, CheckCircle2, GraduationCap, Hand, HeartPulse, ScanFace, ShieldCheck, TicketCheck, TriangleAlert, Wallet } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { useLanguage } from '../../app/language'
import { api } from './api'
import { FaceCapture } from './FaceCapture'
import { PalmCapture } from './PalmCapture'
import { say } from '../b1pay/pos/voice'
import { programGroups, programs } from './programs'
import { PinInput } from './PinInput'
import { PasswordInput } from '../../shared/PasswordInput'
import { DatePick } from '../../shared/DatePick'
import { findUniversity, isValidStudentId, normalizeStudentId, universities } from './universities'
import { refreshB1attendSession } from '../b1attend/data/auth'
import './register.css'

type Service = 'b1pay' | 'b1attend'
/** B1Pass and B1Care are not separate memberships: they run on the B1Pay wallet and its palm and face templates, so picking one adds B1Pay for the account. */
type Extra = 'b1pass' | 'b1care'
type Choice = Service | Extra
const choices: { id: Choice; name: string; icon: typeof Wallet; summary: string; adds?: string }[] = [
  { id: 'b1pay', name: 'B1Pay', icon: Wallet, summary: 'Pay with biometrics', adds: '' },
  { id: 'b1attend', name: 'B1Attend', icon: GraduationCap, summary: 'Record class attendance', adds: '' },
  { id: 'b1pass', name: 'B1Pass', icon: TicketCheck, summary: 'Tickets and memberships', adds: '' },
  { id: 'b1care', name: 'B1Care', icon: HeartPulse, summary: 'Clinic visits and appointments', adds: '' },
]
type Step = 'services' | 'details' | 'consent' | 'reauth' | 'palm' | 'face' | 'done'
type VerifyResult = { matched: boolean; score: number; threshold: number }
type Me = { full_name: string; services: string[]; palm_enrolled: boolean; face_enrolled?: boolean; biometric_next_change?: { palm: string | null; face: string | null } }
const registerSteps: Step[] = ['services', 'details', 'consent', 'palm', 'face', 'done']
// /register?enroll=b1attend: a signed-in user adds or replaces palm and face templates; no new account.
const enrollSteps: Step[] = ['reauth', 'palm', 'face', 'done']
const stepLabels: Record<Step, string> = { services: 'Services', details: 'Details', consent: 'Consent', reauth: 'Password', palm: 'Palm', face: 'Face', done: 'Done' }

const errorText: Record<string, string> = {
  account_unavailable: 'This username or student ID is already registered. If it is yours, log in instead.',
  bad_credentials: 'The password is not correct.',
  login_required: 'Your sign-in has expired. Log in again.',
  invalid_input: 'Check the form: name, username (3–32 letters, digits, _ or .), a password of at least 8 characters and a 4-digit PIN.',
  pin_required: 'Set a 4-digit PIN for B1Pay.',
  student_profile_required: 'Choose your university and enter your student ID.',
  palm_consent_required: 'Palm consent is required for each selected service.',
  poor_quality: 'The palm images were too dark, flat or blurry. Try again with better light.',
  inconsistent_samples: 'The samples did not look like the same palm. Hold still and try again.',
  face_consent_required: 'Face consent is required for each selected service.',
  face_model_unavailable: 'The face model is not available on the server.',
  palm_model_unavailable: 'The palm model is not available on the server.',
  enrollment_session_expired: 'The enrollment session expired. Start again.',
  enrollment_session_required: 'The enrollment session expired. Start again.',
  too_many_requests: 'Too many attempts. Wait a minute and try again.',
  biometric_change_limit: 'Your palm and face can each be changed once a day. Try again later.',
  b1pay_required: 'B1Pass and B1Care need B1Pay.',
  network: 'The server could not be reached.',
}

const emptyForm = {
  fullName: '', username: '', password: '', confirm: '', pin: '', pinConfirm: '',
  university: '', studentId: '', program: programs[0], birthDate: '', sex: '', bloodType: '',
}
const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']
type Form = typeof emptyForm
type Errors = Partial<Record<keyof Form, string>>

/** Same rule as easy_pin() in backend/app/api.py. */
const isEasyPin = (pin: string) => new Set(pin).size === 1 || '0123456789'.includes(pin) || '9876543210'.includes(pin)

function validate(form: Form, services: Service[], extras: Extra[]): Errors {
  const e: Errors = {}
  if (form.fullName.trim().length < 2) e.fullName = 'Enter your full name.'
  if (!/^[A-Za-z0-9_.]{3,32}$/.test(form.username)) e.username = '3–32 letters, digits, _ or .'
  if (form.password.length < 8) e.password = 'Use at least 8 characters.'
  if (form.confirm !== form.password) e.confirm = 'Passwords do not match.'
  if (services.includes('b1pay')) {
    if (!/^\d{4}$/.test(form.pin)) e.pin = 'PIN must be 4 digits.'
    else if (isEasyPin(form.pin)) e.pin = 'Avoid easy PINs like 1111 or 1234.'
    if (form.pinConfirm !== form.pin) e.pinConfirm = 'PINs do not match.'
  }
  if (services.includes('b1attend')) {
    if (!findUniversity(form.university)) e.university = 'Choose your university.'
    else if (!isValidStudentId(form.university, form.studentId)) e.studentId = findUniversity(form.university)!.rule
  }
  if (extras.includes('b1care') && form.birthDate) {
    const born = new Date(`${form.birthDate}T00:00:00`)
    if (Number.isNaN(born.getTime()) || born > new Date() || born.getFullYear() < 1900) e.birthDate = 'Enter a valid date of birth.'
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
  const enrollFor = params.get('enroll') === 'b1attend' ? 'b1attend' : null
  // /register?enroll=b1attend&only=palm|face: from the profile, change just one biometric.
  const only = enrollFor && (params.get('only') === 'palm' || params.get('only') === 'face') ? params.get('only') as 'palm' | 'face' : null
  const steps: Step[] = enrollFor ? (only ? ['reauth', only, 'done'] : enrollSteps) : registerSteps
  const [step, setStep] = useState<Step>(enrollFor ? 'reauth' : 'services')
  // Enrollment mode: who is signed in (undefined while checking, null when not signed in).
  const [me, setMe] = useState<Me | null | undefined>(enrollFor ? undefined : null)
  const [reauthPassword, setReauthPassword] = useState('')
  useEffect(() => { if (step === 'palm') say('camera_denied', voiceLang) }, [step]) // eslint-disable-line react-hooks/exhaustive-deps -- asks for the camera once, when the palm step opens
  const [direction, setDirection] = useState(1)
  const [services, setServices] = useState<Service[]>(() => {
    const s = params.get('service')
    return s === 'b1pay' || s === 'b1attend' ? [s] : s === 'b1pass' || s === 'b1care' ? ['b1pay'] : []
  })
  const [extras, setExtras] = useState<Extra[]>(() => {
    const s = params.get('service')
    return s === 'b1pass' || s === 'b1care' ? [s] : []
  })
  const [form, setForm] = useState<Form>(emptyForm)
  const [touched, setTouched] = useState(false)
  const [blurred, setBlurred] = useState<Partial<Record<keyof Form, boolean>>>({})
  const stepRef = useRef<HTMLDivElement>(null)
  const [consent, setConsent] = useState<Record<Service, boolean>>({ b1pay: false, b1attend: false })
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

  const errors = useMemo(() => validate(form, services, extras), [form, services, extras])
  const strength = passwordStrength(form.password)

  // Move focus to the new step so keyboard and screen-reader users land at its start.
  useEffect(() => { stepRef.current?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true }) }, [step])
  const index = steps.indexOf(step)
  const waitUntil = only && me ? me.biometric_next_change?.[only] ?? null : null
  const fail = (code: string) => { setErrorCode(code); setError(errorText[code] ?? 'Something went wrong. Try again.') }
  const loginPath = enrollFor === 'b1attend' || services.includes('b1attend') ? '/b1attend/login' : '/b1pay/login'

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
      full_name: form.fullName.trim(), username: form.username, password: form.password, services,
      palm_consent: true, face_consent: true,
      pin: services.includes('b1pay') ? form.pin : undefined,
      b1attend: services.includes('b1attend')
        ? { university: form.university, student_id: normalizeStudentId(form.studentId), program: form.program }
        : undefined,
      extras,
      b1care_birth_date: extras.includes('b1care') && form.birthDate ? form.birthDate : undefined,
      b1care_sex: extras.includes('b1care') && form.sex ? form.sex : undefined,
      b1care_blood_type: extras.includes('b1care') && form.bloodType ? form.bloodType : undefined,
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
    go(only ?? 'palm')
  }

  async function finishEnrollment() {
    await refreshB1attendSession() // dashboard shows the new palm/face status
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
      <Heading title="Choose your services" text="Pick what you need. You can add more later." />
      <fieldset className="service-grid">
        <legend className="sr-only">{t('Select services')}</legend>
        {choices.map(({ name, id, summary, icon: Icon }) => {
          const isExtra = id === 'b1pass' || id === 'b1care'
          const needed = id === 'b1pay' && extras.length > 0
          const on = isExtra ? extras.includes(id) : services.includes(id)
          const toggle = (checked: boolean) => {
            if (isExtra) {
              setExtras(list => checked ? [...list, id] : list.filter(x => x !== id))
              if (checked) setServices(list => list.includes('b1pay') ? list : [...list, 'b1pay'])
            } else setServices(list => checked ? [...list, id] : list.filter(x => x !== id))
          }
          return (
            <label className={`service-tile service-${id}${on ? ' is-on' : ''}${needed ? ' is-needed' : ''}`} key={id}>
              <input type="checkbox" checked={on} disabled={needed} onChange={e => toggle(e.target.checked)} />
              <span className="service-tile-icon"><Icon aria-hidden="true" /></span>
              <strong>{name}</strong>
              <small>{t(summary)}</small>
              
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
            <div className="form-row pin-pair">
              <PinInput label="Wallet PIN" value={form.pin} onChange={v => setForm(f => ({ ...f, pin: v }))} onBlur={() => markBlurred('pin')}
                error={touched || blurred.pin ? errors.pin : undefined} hint="4 digits. Asked at the POS for large payments." />
              <PinInput label="Confirm PIN" value={form.pinConfirm} onChange={v => setForm(f => ({ ...f, pinConfirm: v }))} onBlur={() => markBlurred('pinConfirm')}
                error={touched || blurred.pinConfirm ? errors.pinConfirm : undefined} enterKeyHint="done" />
            </div>
          </motion.div>
        )}
        {services.includes('b1attend') && (
          <motion.div key="b1attend" className="form-section form-b1attend" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <h3>B1Attend <span>{t('Student')}</span></h3>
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
                  {programGroups.map(g => (
                    <optgroup key={g.group} label={t(g.group)}>
                      {g.programs.map(p => <option key={p} value={p}>{t(p)}</option>)}
                    </optgroup>
                  ))}
                </select>
              </label>
            </div>
          </motion.div>
        )}
        {extras.includes('b1pass') && (
          <motion.div key="b1pass" className="form-section form-b1pass" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <h3>B1Pass <span>{t('Tickets')}</span></h3>
            <p className="form-note form-note-ok"><CheckCircle2 size={16} aria-hidden="true" /> {t('Your passes are collected in your B1Pass wallet automatically. Tickets are paid from your B1Pay wallet.')}</p>
          </motion.div>
        )}
        {extras.includes('b1care') && (
          <motion.div key="b1care" className="form-section form-b1care" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <div className="form-care-head">
              <span className="form-care-icon"><HeartPulse size={22} aria-hidden="true" /></span>
              <div><h3>B1Care</h3><p>{t('Basic patient details')}</p></div>
            </div>
            <DatePick dark accent="#e0485a" label={t('Date of birth')} value={form.birthDate} locale={language === 'mn' ? 'mn-MN' : 'en-US'}
              onChange={value => setForm(f => ({ ...f, birthDate: value }))} onBlur={() => markBlurred('birthDate')}
              error={touched || blurred.birthDate ? (errors.birthDate ? t(errors.birthDate) : undefined) : undefined} />
            <fieldset className="form-radios">
              <legend>{t('Sex (optional)')}</legend>
              {([['male', 'Male'], ['female', 'Female'], ['unspecified', 'Prefer not to say']] as const).map(([value, label]) => (
                <label key={value} className={form.sex === value ? 'is-on' : ''}>
                  <input type="radio" name="sex" value={value} checked={form.sex === value} onChange={() => setForm(f => ({ ...f, sex: value }))} />
                  <i aria-hidden="true" />{t(label)}
                </label>
              ))}
            </fieldset>
            <label className="register-field">
              {t('Blood type (optional)')}
              <select name="bloodType" value={form.bloodType} onChange={set('bloodType')}>
                <option value="">{t('Not sure / fill in later')}</option>
                {BLOOD_TYPES.map(b => <option key={b} value={b}>{b.replace('-', '−')}</option>)}
              </select>
            </label>
            <p className="form-note form-note-ok"><ShieldCheck size={16} aria-hidden="true" /> {t('A demo health profile. You can add more details later, in your B1Care portal. Nothing medical is asked here.')}</p>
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
              <strong>{s === 'b1pay' ? 'B1Pay' : 'B1Attend'}</strong>
              <small>{t(s === 'b1pay'
                ? (extras.length
                  ? 'I allow B1Pay, and B1Pass and B1Care which run on it, to use my palm and face templates to find my account (1:N). A match alone never moves money or opens a record.'
                  : 'I allow B1Pay to use my palm and face templates to find my account at the POS (1:N). A match alone never moves money.')
                : 'I allow B1Attend to use my palm and face templates to record my class attendance.')}</small>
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
        <Heading title="Log in first" text="Palm and face registration is for a signed-in BioOne account. Log in with your username and password, then come back here." />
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
        {waitUntil && <p className="register-error" role="alert"><TriangleAlert size={16} aria-hidden="true" /> {t('You can change this again after')} {new Date(waitUntil).toLocaleString(language === 'mn' ? 'mn-MN' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })}.</p>}
        <form id="reauth-form" onSubmit={e => { e.preventDefault(); if (reauthPassword) void confirmPassword() }}>
          <label className="register-field">
            <span>{t('Password')}</span>
            <PasswordInput name="reauth" value={reauthPassword} onChange={e => setReauthPassword(e.target.value)} autoComplete="current-password" autoFocus />
          </label>
        </form>
      </>
      footer = <>
        <Link className="btn btn-secondary" to={only ? '/profile' : '/b1attend/dashboard'}><ArrowLeft size={16} aria-hidden="true" /> {t('Back')}</Link>
        <button type="submit" form="reauth-form" className="btn btn-primary" disabled={busy || !reauthPassword || Boolean(waitUntil)}>
          {t(busy ? 'Checking…' : 'Continue')} <ArrowRight size={16} aria-hidden="true" />
        </button>
      </>
    }
  } else if (step === 'palm') {
    body = <>
      <Heading title="Register your palm" text={only ? 'Show your open palm in three positions: centre, closer, farther. It takes about 20 seconds.' : 'Step 1 of 2. Show your open palm in three positions: centre, closer, farther. It takes about 20 seconds.'} />
      {palmSaved
        ? <SavedCard icon={<Hand size={22} aria-hidden="true" />} text="Palm template saved" />
        : busy ? <p className="register-wait">{t('Saving…')}</p>
          : <PalmCapture key={palmAttempt} needed={9} stages={3} onDone={samples => void enrollPalm(samples)} onCancel={() => setPalmAttempt(a => a + 1)} onSignal={captureVoice('palm')} />}
      {errorBox}
    </>
    footer = <>
      <span />
      <button type="button" className="btn btn-primary" disabled={!palmSaved} onClick={() => void (only === 'palm' ? finishEnrollment() : go('face'))}>{t(only === 'palm' ? 'Finish' : 'Continue')} <ArrowRight size={16} aria-hidden="true" /></button>
    </>
  } else if (step === 'face') {
    body = <>
      <Heading title="Register your face" text={only ? 'Face works as a second option when your hands are busy.' : 'Step 2 of 2. Face works as a second option when your hands are busy.'} />
      {faceSaved
        ? <SavedCard icon={<ScanFace size={22} aria-hidden="true" />} text="Face template saved" />
        : busy ? <p className="register-wait">{t('Saving…')}</p>
          : <FaceCapture key={faceAttempt} needed={5} onDone={samples => void enrollFace(samples)} onCancel={() => setFaceAttempt(a => a + 1)} onSignal={captureVoice('face')} />}
      {errorBox}
    </>
    footer = <>
      {only === 'face' ? <span /> : back('palm')}
      <button type="button" className="btn btn-primary" disabled={!faceSaved} onClick={() => void (enrollFor ? finishEnrollment() : go('done'))}>{t('Finish')} <ArrowRight size={16} aria-hidden="true" /></button>
    </>
  } else if (enrollFor) {
    body = <div className="register-done" role="status">
      <motion.div className="done-mark" initial={reduce ? false : { scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 16 }}>
        <CheckCircle2 size={48} aria-hidden="true" />
      </motion.div>
      <h1>{t(only === 'palm' ? 'Palm updated' : only === 'face' ? 'Face updated' : 'Palm and face registered')}</h1>
      <ul className="done-summary">
        {only !== 'face' && <li><Hand size={15} aria-hidden="true" /> {t('Palm')}: {t('saved on the server')}</li>}
        {only !== 'palm' && <li><ScanFace size={15} aria-hidden="true" /> {t('Face')}: {t('saved on the server')}</li>}
      </ul>
      <div className="done-actions">
        {only
          ? <Link className="btn btn-primary" to="/profile">{t('Back to profile')} <ArrowRight size={16} aria-hidden="true" /></Link>
          : <Link className="btn btn-primary" to="/b1attend/dashboard">{t('Back to B1Attend')} <ArrowRight size={16} aria-hidden="true" /></Link>}
      </div>
    </div>
  } else {
    const names = [...services.map(s => (s === 'b1pay' ? 'B1Pay' : 'B1Attend')), ...extras.map(x => (x === 'b1pass' ? 'B1Pass' : 'B1Care'))].join(', ')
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
        {services.includes('b1attend') && <Link className={`btn ${services.includes('b1pay') ? 'btn-secondary' : 'btn-primary'}`} to="/b1attend">{t('Open B1Attend')} <ArrowRight size={16} aria-hidden="true" /></Link>}
        {extras.includes('b1pass') && <Link className="btn btn-secondary" to="/b1pass/dashboard">{t('Open B1Pass')} <ArrowRight size={16} aria-hidden="true" /></Link>}
        {extras.includes('b1care') && <Link className="btn btn-secondary" to="/b1care/dashboard">{t('Open B1Care')} <ArrowRight size={16} aria-hidden="true" /></Link>}
        <Link className="btn btn-secondary" to="/">{t('Back to BioOne')}</Link>
      </div>
    </div>
  }

  return (
    <section className="registration container with-ascii">
      <div className="page-ascii" aria-hidden="true"><SiteBackdrop /></div>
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
        {step === 'services' && <p className="register-signin">{t('Already have an account?')} <Link to={`/${services[0] ?? 'b1pay'}/login`}>{t('Log in')}</Link></p>}
        {footer && <div className="register-footer">{footer}</div>}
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
