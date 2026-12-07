import { useEffect, useState } from 'react'
import { ArrowLeft, LogIn } from 'lucide-react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { registrationLink } from '../account/registration'
import { PasswordInput } from '../../shared/PasswordInput'
import { useB1attendTheme } from './data/theme'
import { ThemeToggle } from './ThemeToggle'
import { signIn, signOut, useB1attendSession } from './data/auth'
import { useB1attendLanguage as useLanguage } from './i18n'
import '../../shared/product-pages.css'
import './b1attend.css'
import { ProductName } from '../../shared/ProductName'

const errorText: Record<string, string> = {
  bad_credentials: 'Wrong username or password.',
  too_many_requests: 'Too many attempts. Wait a moment and try again.',
  network: 'Cannot reach the BioOne backend.',
}

export function Login() {
  const { t } = useLanguage()
  const session = useB1attendSession()
  const navigate = useNavigate()
  const theme = useB1attendTheme()
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Login is for a student's own BioOne account. A teacher demo session (from the landing page) is ended here,
  // so the form shows instead of the teacher dashboard.
  const demo = session?.mode === 'demo'
  useEffect(() => { if (demo) void signOut() }, [demo])
  if (session && !demo) return <Navigate to="/b1attend/dashboard" replace />

  return (
    <article className="service-page b1attend-app" data-product="B1Attend" data-theme={theme}>
      <div className="container b1attend-auth">
        <div className="b1attend-auth-top"><Link className="service-back" to="/b1attend"><ArrowLeft size={16} /><ProductName name="B1Attend" /></Link><ThemeToggle /></div>
        <section className="b1attend-card b1attend-login" aria-labelledby="login-title">
          <h1 id="login-title">{t('Sign in to B1Attend')}</h1>
          <p className="b1attend-muted">{t('Students: sign in with the BioOne username and password you registered with to see your classes and attendance.')}</p>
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
          <p className="b1attend-muted"><Link className="b1attend-link" to="/forgot-password?from=b1attend">{t('Forgot your password?')}</Link></p>
          <p className="b1attend-muted">{t('No account yet?')} <Link className="b1attend-link" to={registrationLink('/b1attend')}>{t('Create an account')}</Link></p>
        </section>
      </div>
    </article>
  )
}
