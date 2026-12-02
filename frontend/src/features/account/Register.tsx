import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { activeProducts } from '../../app/products'
import { useLanguage } from '../../app/language'
import { api } from './api'
import { PalmCapture } from './PalmCapture'
import './register.css'

type Step = 'details' | 'consent' | 'enroll' | 'verify' | 'done'
type Form = { fullName: string; email: string; phone: string; username: string; password: string }
type VerifyResult = { matched: boolean; scores: { hog: number; cnn: number }; thresholds: { hog: number; cnn: number } }

const errors: Record<string, string> = {
  account_unavailable: 'An account with these details already exists or cannot be created.',
  invalid_input: 'Check the form: name, email, phone, username (3–32 letters, digits, _ or .) and a password of at least 8 characters.',
  palm_consent_required: 'Palm consent is required for each selected service.',
  poor_quality: 'The palm images were too dark, flat or blurry. Try again with better light.',
  inconsistent_samples: 'The samples did not look like the same palm. Hold still and try again.',
  palm_model_unavailable: 'The palm model is not available on the server.',
  enrollment_session_expired: 'The enrollment session expired. Start again.',
  enrollment_session_required: 'The enrollment session expired. Start again.',
  too_many_requests: 'Too many attempts. Wait a minute and try again.',
  network: 'The server could not be reached.',
}

export function Register() {
  const { t } = useLanguage()
  const [params] = useSearchParams()
  const [step, setStep] = useState<Step>('details')
  const [selected, setSelected] = useState(() => activeProducts.filter(p => p.path.slice(1) === params.get('service')).map(p => p.path))
  const [form, setForm] = useState<Form>({ fullName: '', email: '', phone: '', username: '', password: '' })
  const [consents, setConsents] = useState<string[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<VerifyResult | null>(null)
  const services = selected.map(path => path.slice(1))
  const set = (key: keyof Form) => (event: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: event.target.value })
  const fail = (code: string) => setError(errors[code] ?? 'Something went wrong. Try again.')

  async function register() {
    setBusy(true); setError('')
    const response = await api('/api/auth/register', {
      full_name: form.fullName, email: form.email, phone: form.phone, username: form.username, password: form.password,
      services, palm_consent: true,
    })
    setBusy(false)
    if (!response.ok) return fail(response.code)
    setStep('enroll')
  }

  async function enroll(samples: string[]) {
    setBusy(true); setError('')
    const response = await api('/api/biometric/palm/enroll', { samples })
    setBusy(false)
    if (!response.ok) { fail(response.code); return setStep('enroll') }
    setStep('verify')
  }

  async function verify(samples: string[]) {
    setBusy(true); setError('')
    const response = await api<VerifyResult>('/api/biometric/palm/verify', { sample: samples[0] })
    setBusy(false)
    if (!response.ok) { fail(response.code); return setStep('verify') }
    setResult(response.data); setStep('done')
  }

  const names = Object.fromEntries(activeProducts.map(p => [p.path, p.name]))
  return <section className="registration container">
    <div className={`registration-card${step === 'enroll' || step === 'verify' ? ' wide' : ''}`}>
      <p className="demo-badge">{t('Demo mode · contact verification (OTP) and face enrollment are not enabled yet')}</p>
      <h1>{t('Register')}</h1>
      <div aria-live="polite" role="status">{error && <p className="form-error">{t(error)}</p>}</div>

      {step === 'details' && <form onSubmit={event => { event.preventDefault(); if (selected.length) { setError(''); setStep('consent') } }}>
        <p>{t('Choose B1Pay, B1ID or both for your BioOne account.')}</p>
        <fieldset>
          <legend>{t('Select services')}</legend>
          {activeProducts.map(({ name, path, summary, icon: Icon }) =>
            <label className="service-choice" key={path}>
              <Icon aria-hidden="true" /><span><strong>{name}</strong><small>{t(summary)}</small></span>
              <input type="checkbox" checked={selected.includes(path)} onChange={event =>
                setSelected(event.target.checked ? [...selected, path] : selected.filter(p => p !== path))} />
            </label>)}
        </fieldset>
        <fieldset className="fields">
          <legend>{t('Your details')}</legend>
          <label>{t('Full name')}<input required minLength={2} maxLength={100} autoComplete="name" value={form.fullName} onChange={set('fullName')} /></label>
          <label>{t('Email')}<input required type="email" autoComplete="email" value={form.email} onChange={set('email')} /></label>
          <label>{t('Phone')}<input required type="tel" autoComplete="tel" placeholder="+976…" value={form.phone} onChange={set('phone')} /></label>
          <label>{t('Username')}<input required pattern="[A-Za-z0-9_.]{3,32}" autoComplete="username" value={form.username} onChange={set('username')} /></label>
          <label>{t('Password')}<input required type="password" minLength={8} maxLength={128} autoComplete="new-password" value={form.password} onChange={set('password')} /></label>
        </fieldset>
        <button className="btn btn-primary" disabled={!selected.length}>{t('Continue')}</button>
      </form>}

      {step === 'consent' && <form onSubmit={event => { event.preventDefault(); void register() }}>
        <h2>{t('Palm recognition consent')}</h2>
        <p>{t('We will use your camera to capture a few images of your palm. Only a mathematical template is stored, never the photos. You can withdraw consent later.')}</p>
        <fieldset>
          {selected.map(path => <label className="consent" key={path}>
            <input type="checkbox" required checked={consents.includes(path)} onChange={event =>
              setConsents(event.target.checked ? [...consents, path] : consents.filter(p => p !== path))} />
            <span>{t('I agree that')} {names[path]} {t('may use my palm template to recognize me.')}</span>
          </label>)}
        </fieldset>
        <div className="actions">
          <button type="button" className="btn" onClick={() => setStep('details')}>{t('Back')}</button>
          <button className="btn btn-primary" disabled={busy || consents.length !== selected.length}>{t('Create account')}</button>
        </div>
      </form>}

      {step === 'enroll' && <>
        <h2>{t('Register your palm')}</h2>
        <p>{t('Hold your open palm facing the camera until the bar fills.')}</p>
        {busy ? <p>{t('Saving…')}</p> : <PalmCapture needed={4} onDone={enroll} onCancel={() => setStep('consent')} />}
      </>}

      {step === 'verify' && <>
        <h2>{t('Check your palm')}</h2>
        <p>{t('Show the same palm once more to confirm it is recognized.')}</p>
        {busy ? <p>{t('Checking…')}</p> : <PalmCapture needed={1} onDone={verify} onCancel={() => setStep('done')} />}
      </>}

      {step === 'done' && <section className="registration-review">
        <h2>{t('Account created')}</h2>
        <p>{t('Your palm template is saved for')} {selected.map(p => names[p]).join(', ')}.</p>
        {result && <div className={`verify ${result.matched ? 'ok' : 'bad'}`}>
          <strong>{result.matched ? t('Palm recognized') : t('Palm not recognized')}</strong>
          <small>HOG+LR {result.scores.hog.toFixed(3)} (≥ {result.thresholds.hog.toFixed(3)}) · CNN {result.scores.cnn.toFixed(3)}</small>
          <small>{t('Experimental: the model was trained on Tongji ROI images, not webcam captures, so webcam results can be unreliable.')}</small>
        </div>}
        <div className="actions">
          <button className="btn" onClick={() => { setResult(null); setStep('verify') }}>{t('Check again')}</button>
          <Link className="btn btn-primary" to={selected[0] ?? '/'}>{t('Continue')}</Link>
        </div>
      </section>}
    </div>
  </section>
}
