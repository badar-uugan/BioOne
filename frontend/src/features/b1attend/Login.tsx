import { useState } from 'react'
import { ArrowLeft, ClipboardList, GraduationCap, LogIn } from 'lucide-react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { registrationLink } from '../account/registration'
import { PasswordInput } from '../../shared/PasswordInput'
import { DEMO_PASSWORD, demoAccounts, signIn, useB1attendSession } from './data/auth'
import { useB1attendLanguage as useLanguage } from './i18n'
import '../../shared/product-pages.css'
import './b1attend.css'

const errorText: Record<string, string> = {
  bad_credentials: 'Wrong username or password.',
  too_many_requests: 'Too many attempts. Wait a moment and try again.',
  network: 'Cannot reach the BioOne backend. Demo accounts still work.',
}

export function Login() {
  const { t } = useLanguage()
  const session = useB1attendSession()
  const navigate = useNavigate()
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (session) return <Navigate to="/b1attend/dashboard" replace />

  return (
    <article className="service-page b1attend-app" data-product="B1Attend">
      <div className="container b1attend-auth">
        <Link className="service-back" to="/b1attend"><ArrowLeft size={16} />B1Attend</Link>
        <section className="b1attend-card b1attend-login" aria-labelledby="login-title">
          <h1 id="login-title">{t('Sign in to B1Attend')}</h1>
          <p className="b1attend-muted">{t('Use your BioOne username and password. Your account decides whether you see the teacher or the student dashboard.')}</p>
          <form onSubmit={async event => {
            event.preventDefault()
            setBusy(true)
            const result = await signIn(login, password)
            setBusy(false)
            if (result.ok) navigate('/b1attend/dashboard')
            else setError(result.reason)
          }}>
            <label className="b1attend-field">{t('Username')}
              <input type="text" autoComplete="username" autoCapitalize="none" required value={login}
                onChange={event => { setLogin(event.target.value); setError('') }} />
            </label>
            <label className="b1attend-field">{t('Password')}
              <PasswordInput autoComplete="current-password" required value={password}
                onChange={event => { setPassword(event.target.value); setError('') }} />
            </label>
            {error && <p className="b1attend-error" role="alert">{t(errorText[error] ?? errorText.network)}</p>}
            <button className="b1attend-btn" disabled={busy}><LogIn size={16} aria-hidden="true" />{busy ? t('Signing in…') : t('Sign in')}</button>
          </form>
          <p className="b1attend-muted">{t('No account yet?')} <Link className="b1attend-link" to={registrationLink('/b1attend')}>{t('Create an account')}</Link></p>
          <div className="b1attend-demo-accounts">
            <p>{t('Demo accounts (password: {password})').replace('{password}', DEMO_PASSWORD)}</p>
            <ul>
              {demoAccounts.map(account => {
                const Icon = account.role === 'teacher' ? ClipboardList : GraduationCap
                return (
                  <li key={account.email}>
                    <button type="button" onClick={() => { setLogin(account.email); setPassword(DEMO_PASSWORD); setError('') }}>
                      <Icon size={15} aria-hidden="true" />
                      <span>{account.name}</span>
                      <small>{t(account.role === 'teacher' ? 'Teacher' : 'Student')}</small>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        </section>
      </div>
    </article>
  )
}
