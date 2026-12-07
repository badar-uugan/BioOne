import { useState } from 'react'
import { ArrowLeft, LogIn, UserRound } from 'lucide-react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { DEMO_PASSWORD, signIn, useDemoAccounts, useSession } from './data/accounts'
import { registrationLink } from '../account/registration'
import { PasswordInput } from '../../shared/PasswordInput'
import { useB1payLanguage } from './i18n'
import { ModeBadge } from './ModeBadge'
import { useBackendMode } from './data/mode'
import '../../shared/product-pages.css'
import './b1pay.css'
import { ProductName } from '../../shared/ProductName'

export function Login() {
  const { t } = useB1payLanguage()
  const session = useSession()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const accounts = useDemoAccounts().filter(a => a.services.includes('b1pay')).slice(0, 3)
  const mode = useBackendMode()
  const [email, setEmail] = useState(params.get('email') ?? '')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (session) return <Navigate to="/b1pay/dashboard" replace />

  return (
    <article className="service-page b1pay-app" data-product="B1Pay">
      <div className="container b1pay-auth">
        <Link className="service-back" to="/b1pay"><ArrowLeft size={16} /><ProductName name="B1Pay" /></Link>
        <section className="b1pay-card b1pay-login" aria-labelledby="login-title">
          <div className="b1pay-login-head">
            <h1 id="login-title">{t('Sign in to B1Pay')}</h1>
            <ModeBadge mode={mode} />
          </div>
          <p className="b1pay-muted">{t('Use your BioOne username and password. Biometrics are for paying at the counter, not for signing in.')}</p>
          <form onSubmit={async e => {
            e.preventDefault()
            setBusy(true)
            const result = await signIn(email, password)
            setBusy(false)
            // An account without B1Pay but with B1Attend goes to its own dashboard instead of a dead end.
            if (result.ok) navigate(!result.account.services.includes('b1pay') && result.account.services.includes('b1attend') ? '/b1attend/dashboard' : '/b1pay/dashboard')
            else setError(result.reason)
          }}>
            <label className="b1pay-field">{t('Username')}
              <input type="text" autoComplete="username" autoCapitalize="none" required value={email} onChange={e => { setEmail(e.target.value); setError('') }} />
            </label>
            <label className="b1pay-field">{t('Password')}
              <PasswordInput autoComplete="current-password" required value={password} onChange={e => { setPassword(e.target.value); setError('') }} />
            </label>
            {error && <p className="b1pay-error" role="alert">{t(error)}</p>}
            <button className="b1pay-btn" disabled={busy}><LogIn size={16} />{busy ? t('Signing in…') : t('Sign in')}</button>
          </form>
          <p className="b1pay-muted">{t('No account yet?')} <Link className="b1pay-link" to={registrationLink('/b1pay')}>{t('Create an account')}</Link></p>
          {accounts.length > 0 && (
            <div className="b1pay-demo-accounts">
              <p>{t('Demo accounts (password: {password})').replace('{password}', DEMO_PASSWORD)}</p>
              <ul>
                {accounts.map(a => (
                  <li key={a.id}><button type="button" onClick={() => { setEmail(a.email); setPassword(DEMO_PASSWORD); setError('') }}>
                    <UserRound size={15} aria-hidden="true" /><span>{a.name}</span><small>{a.email}</small>
                  </button></li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    </article>
  )
}
