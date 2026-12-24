import { GlassActionButton } from '../../components/liquid-glass/glass-action-button'
import { useWaveNavigate } from './useWaveNavigate'
import { SiteBackdrop } from '../../shared/SiteBackdrop'
import { useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { PasswordInput } from '../../shared/PasswordInput'
import { safeNext } from '../../shared/session'
import { useLanguage } from '../../app/language'
import { registrationLink } from './registration'
import { landingFor } from './landing'
import { signIn, useSession } from '../b1pay/data/accounts'
import { solutions } from '../../app/products'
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
  const { button, waveTo } = useWaveNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const from = params.get('from')
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Rejects when the sign-in fails, so the button never shows success.
  async function submit() {
    setBusy(true); setError('')
    const result = await signIn(login, password)
    if (result.ok) return waveTo(landingFor(result.account.services, next, from), { replace: true })
    setBusy(false)
    setError(result.reason)
    throw new Error(result.reason)
  }

  // Someone already signed in goes straight on. While this form signs in, the button's success and the wave come first.
  if (session?.mode === 'api' && !busy) return <Navigate to={landingFor(session.account.services, next, from)} replace />

  const origin = from === 'b1pay' || from === 'b1attend' || from === 'b1pass' || from === 'b1care' ? from : null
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
          <form className="login-fields" noValidate onSubmit={event => event.preventDefault()}>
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
            <GlassActionButton ref={button} type="submit" joined size="lg" material="tinted" className="login-submit bg-[#0a6cff] text-white"
              pendingLabel={t('Signing in…')} successLabel={t('Success')} onAction={submit}>
              {t('Sign in')}
            </GlassActionButton>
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
