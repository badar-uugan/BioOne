import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Activity as ActivityIcon, ArrowLeft, Gauge, LayoutDashboard, LogOut, Users as UsersIcon } from 'lucide-react'
import { Activity } from './Activity'
import { call, type Me } from './api'
import { useAdminLanguage } from './i18n'
import { Overview } from './Overview'
import { Tuning } from './Tuning'
import { Users } from './Users'
import './admin.css'

type View = 'overview' | 'users' | 'recognition' | 'activity'
const nav: { id: View; label: string; icon: typeof Gauge }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'users', label: 'Users', icon: UsersIcon },
  { id: 'recognition', label: 'Recognition', icon: Gauge },
  { id: 'activity', label: 'Activity', icon: ActivityIcon },
]

function SignIn({ onSignedIn }: { onSignedIn: (me: Me) => void }) {
  const { t, reason } = useAdminLanguage()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    const result = await call<{ id: string; full_name: string; role: 'admin' }>('POST', '/login', { login: String(form.get('login')), password: String(form.get('password')) })
    setBusy(false)
    if (!result.ok) return setError(reason(result.code))
    const me = await call<Me>('GET', '/me')
    // The password was right but the session cookie did not come back: say so instead of staying silent.
    if (me.ok) onSignedIn(me.data)
    else setError(`${reason(me.code)} (${me.status})`)
  }

  return (
    <main className="admin-login">
      <form onSubmit={event => void submit(event)} className="admin-login-card">
        <p className="admin-eyebrow">BioOne</p>
        <h1>{t('Admin console')}</h1>
        <p className="admin-muted">{t('Admin accounts only. Ordinary BioOne accounts cannot sign in here.')}</p>
        <label>{t('Username or email')}<input name="login" autoComplete="username" required autoFocus /></label>
        <label>{t('Password')}<input name="password" type="password" autoComplete="current-password" required /></label>
        {error && <p role="alert" className="admin-error">{error}</p>}
        <button type="submit" className="admin-btn admin-btn-primary" disabled={busy}>{busy ? t('Signing in…') : t('Sign in')}</button>
        <Link to="/" className="admin-link"><ArrowLeft size={14} aria-hidden="true" /> {t('Back to site')}</Link>
      </form>
    </main>
  )
}

/** /admin: standalone console, outside the public site shell. Every call is re-checked on the server. */
export function AdminPage() {
  const { t, language, setLanguage } = useAdminLanguage()
  const [me, setMe] = useState<Me | null | undefined>(undefined)
  const [view, setView] = useState<View>('overview')

  useEffect(() => {
    document.title = `${t('Admin console')} | BioOne`
    let stale = false
    void call<Me>('GET', '/me').then(result => { if (!stale) setMe(result.ok ? result.data : null) })
    return () => { stale = true }
  }, [t])

  async function signOut() {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' })
    setMe(null)
  }

  if (me === undefined) return <main className="admin-login"><p className="admin-muted">{t('Loading…')}</p></main>
  if (me === null) return <SignIn onSignedIn={setMe} />

  return (
    <div className="admin-app">
      <aside className="admin-side">
        <Link to="/" className="admin-brand" aria-label="BioOne">BioOne<span>{t('Admin console')}</span></Link>
        <nav aria-label={t('Admin console')}>
          {nav.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" className={view === id ? 'is-active' : ''} aria-current={view === id ? 'page' : undefined} onClick={() => setView(id)}>
              <Icon size={17} aria-hidden="true" />{t(label)}
            </button>
          ))}
        </nav>
        <div className="admin-side-foot">
          <button type="button" onClick={() => setLanguage(language === 'mn' ? 'en' : 'mn')} aria-label={language === 'mn' ? 'Switch to English' : 'Монгол хэл рүү солих'}>{language === 'mn' ? 'EN' : 'МН'}</button>
          <span className="admin-me">{me.full_name}</span>
          <button type="button" onClick={() => void signOut()}><LogOut size={16} aria-hidden="true" />{t('Sign out')}</button>
        </div>
      </aside>
      <main className="admin-main">
        <h1>{t(nav.find(item => item.id === view)!.label)}</h1>
        {view === 'overview' && <Overview />}
        {view === 'users' && <Users />}
        {view === 'recognition' && <Tuning />}
        {view === 'activity' && <Activity />}
      </main>
    </div>
  )
}
