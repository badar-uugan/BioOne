import { SiteBackdrop } from '../../shared/SiteBackdrop'
import { useState } from 'react'
import { LogIn } from 'lucide-react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { PasswordInput } from '../../shared/PasswordInput'
import { safeNext } from '../../shared/session'
import { useLanguage } from '../../app/language'
import { registrationLink } from './registration'
import { landingFor } from './landing'
import { signIn, useSession } from '../b1pay/data/accounts'
import { activeProducts, demoProducts } from '../../app/products'
import { ProductName } from '../../shared/ProductName'
import './register.css'
import './login.css'

const errorText: Record<string, string> = {
  bad_credentials: 'Wrong username or password.',
  too_many_requests: 'Too many attempts. Wait a minute and try again.',
  network: 'The server could not be reached.',
}

/** /login: the one BioOne sign-in. One password, one session: every service the account has opens from it. */
export function Login() {
  const { t } = useLanguage()
  const session = useSession()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const from = params.get('from')
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (session?.mode === 'api') return <Navigate to={landingFor(session.account.services, next, from)} replace />

  const origin = from === 'b1pay' || from === 'b1attend' || from === 'b1pass' || from === 'b1care' ? from : null
  const solutions = [...activeProducts, ...demoProducts]
  const originName = solutions.find(product => product.path === `/${origin}`)?.name

  return (
    <main className="registration login-page with-ascii">
      <div className="page-ascii" aria-hidden="true"><SiteBackdrop /></div>
      <div className="login-card">
        <section className="login-form" aria-labelledby="login-title">
          <div className="login-head">
            {originName && <ProductName name={originName} />}
            <h1 id="login-title">{t('Sign in')}</h1>
            <p>{t('One BioOne account opens every service you have.')}</p>
          </div>
          <form className="login-fields" noValidate onSubmit={async event => {
            event.preventDefault()
            setBusy(true)
            const result = await signIn(login, password)
            setBusy(false)
            if (result.ok) navigate(landingFor(result.account.services, next, from), { replace: true })
            else setError(result.reason)
          }}>
            <label className="register-field"><span>{t('Username')}</span>
              <input type="text" autoComplete="username" autoCapitalize="none" required value={login}
                onChange={event => { setLogin(event.target.value); setError('') }} />
            </label>
            <label className="register-field"><span>{t('Password')}</span>
              <PasswordInput autoComplete="current-password" required value={password}
                onChange={event => { setPassword(event.target.value); setError('') }} />
            </label>
            <Link className="login-forgot" to={`/forgot-password${from ? `?from=${from}` : ''}`}>{t('Forgot your password?')}</Link>
            {error && <p className="form-error" role="alert">{t(errorText[error] ?? errorText.network)}</p>}
            <button className="btn btn-primary login-submit" disabled={busy}><LogIn size={16} aria-hidden="true" /> {busy ? t('Signing in…') : t('Sign in')}</button>
          </form>
          <p className="login-foot">
            <span>{t('No account yet?')}</span>
            <Link to={registrationLink(next ?? (from ? `/${from}` : '/'))}>{t('Create an account')}</Link>
          </p>
        </section>
        <aside className="login-aside" aria-label={t('One account, four solutions')}>
          <h2>{t('One account, four solutions')}</h2>
          <ul className="login-products">
            {solutions.map(product => (
              <li key={product.path} className={`login-product is-${product.path.slice(1)}`} aria-current={product.name === originName ? 'true' : undefined}>
                <span><strong><ProductName name={product.name} /></strong><small>{t(product.summary)}</small></span>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </main>
  )
}
