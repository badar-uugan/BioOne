import { useState } from 'react'
import { ArrowLeft, KeyRound } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { PasswordInput } from '../../shared/PasswordInput'
import { useLanguage } from '../../app/language'
import './register.css'

const errorText: Record<string, string> = {
  verification_failed: 'The details do not match this account. Check them and try again.',
  verification_required: 'Enter your phone number or student ID too.',
  invalid_input: 'Check the form: every field is required and the new password needs at least 8 characters.',
  too_many_requests: 'Too many attempts. Wait a few minutes and try again.',
  network: 'The server could not be reached.',
}

/** /forgot-password: the person proves who they are with the details on the account, then sets a new password. */
export function ForgotPassword() {
  const { t } = useLanguage()
  const [params] = useSearchParams()
  const from = params.get('from') === 'b1pay' ? '/b1pay/login' : '/b1attend/login'
  const [form, setForm] = useState({ login: '', fullName: '', phone: '', studentId: '', password: '', confirm: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => { setForm(value => ({ ...value, [key]: event.target.value })); setError('') }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!form.phone.trim() && !form.studentId.trim()) return setError('verification_required')
    if (form.password.length < 8 || form.password !== form.confirm) return setError('invalid_input')
    setBusy(true)
    let response: Response
    try {
      response = await fetch('/api/auth/password/reset', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
        body: JSON.stringify({
          login: form.login.trim(), full_name: form.fullName.trim(), new_password: form.password,
          phone: form.phone.trim() || null, student_id: form.studentId.trim() || null,
        }),
      })
    } catch {
      setBusy(false)
      return setError('network')
    }
    setBusy(false)
    if (response.ok) return setDone(true)
    const body = await response.json().catch(() => ({}))
    setError(response.status === 429 ? 'too_many_requests' : response.status === 422 ? (body.detail === 'verification_required' ? 'verification_required' : 'invalid_input') : response.status === 400 ? 'verification_failed' : 'network')
  }

  return (
    <main className="registration">
      <div className="registration-card">
        <section className="register-step" aria-labelledby="fp-title">
          <div className="register-heading">
            <h1 id="fp-title">{t('Forgot your password?')}</h1>
            <p>{t('Confirm who you are with the details on your account, then choose a new password. You will be signed out everywhere.')}</p>
          </div>
          {done ? (
            <>
              <p role="status" className="form-note">{t('Your password was changed. Sign in with the new password.')}</p>
              <Link className="btn btn-primary" to={from}>{t('Go to sign in')}</Link>
            </>
          ) : (
            <form className="fields" onSubmit={submit} noValidate>
              <label className="register-field"><span>{t('Username or email')}</span>
                <input value={form.login} onChange={set('login')} autoComplete="username" autoCapitalize="none" required /></label>
              <label className="register-field"><span>{t('Full name')}</span>
                <input value={form.fullName} onChange={set('fullName')} autoComplete="name" required /></label>
              <div className="form-row">
                <label className="register-field"><span>{t('Phone number')}</span>
                  <input value={form.phone} onChange={set('phone')} inputMode="tel" autoComplete="tel" /></label>
                <label className="register-field"><span>{t('Student ID')}</span>
                  <input value={form.studentId} onChange={set('studentId')} autoCapitalize="characters" autoComplete="off" /></label>
              </div>
              <small className="form-note">{t('Enter the phone number or the student ID registered on this account (or both).')}</small>
              <label className="register-field"><span>{t('New password')}</span>
                <PasswordInput value={form.password} onChange={set('password')} autoComplete="new-password" required /></label>
              <label className="register-field"><span>{t('Confirm new password')}</span>
                <PasswordInput value={form.confirm} onChange={set('confirm')} autoComplete="new-password" required /></label>
              {error && <p className="form-error" role="alert">{t(errorText[error] ?? errorText.network)}</p>}
              <div className="actions">
                <Link className="btn btn-secondary" to={from}><ArrowLeft size={16} aria-hidden="true" /> {t('Back')}</Link>
                <button className="btn btn-primary" disabled={busy}><KeyRound size={16} aria-hidden="true" /> {busy ? t('Saving…') : t('Set new password')}</button>
              </div>
            </form>
          )}
        </section>
      </div>
    </main>
  )
}
