import { useCallback, useEffect, useState, type FormEvent, type ReactElement } from 'react'
import { Activity as ActivityIcon, ArrowLeft, Gauge, LayoutDashboard, LogOut, PanelLeftClose, PanelLeftOpen, Users as UsersIcon } from 'lucide-react'
import { ThemeToggle } from '@/components/application/theme/theme-toggle'
import { Toaster } from '@/components/base/toast/toast'
import { Tooltip, TooltipTrigger } from '@/components/base/tooltip/tooltip'
import { Focusable } from 'react-aria-components'
import type { DOMAttributes, FocusableElement } from '@react-types/shared'
import '@/styles/globals.css'
import { Activity } from './Activity'
import { call, type Me } from './api'
import { initials } from './format'
import { useAdminLanguage } from './i18n'
import { Overview } from './Overview'
import { Tuning } from './Tuning'
import { Users } from './Users'
import './admin.css'

export type View = 'overview' | 'users' | 'recognition' | 'activity'
/** Where a click on an overview card lands: a view plus an optional filter for it. */
export type Go = (view: View, filter?: string) => void

const nav: { id: View; label: string; hint: string; icon: typeof Gauge }[] = [
  { id: 'overview', label: 'Overview', hint: 'Counts and the last two weeks', icon: LayoutDashboard },
  { id: 'users', label: 'Users', hint: 'Find, edit and enroll accounts', icon: UsersIcon },
  { id: 'recognition', label: 'Recognition', hint: 'Palm scores and thresholds', icon: Gauge },
  { id: 'activity', label: 'Activity', hint: 'Every sign-in, check and admin change', icon: ActivityIcon },
]
const COLLAPSE_KEY = 'bioone.admin.sidebar'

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
    if (!result.ok) {
      setBusy(false)
      return setError(reason(result.code))
    }
    const me = await call<Me>('GET', '/me')
    setBusy(false)
    // The password was right but the session cookie did not come back: say so instead of staying silent.
    if (me.ok) onSignedIn(me.data)
    else setError(`${reason(me.code)} (${me.status})`)
  }

  return (
    <main className="admin-login">
      <form onSubmit={event => void submit(event)} className="admin-login-card">
        <div className="admin-login-top">
          <span className="admin-brand-mark" aria-hidden="true">B1</span>
          <ThemeToggle appearance="segmented" size="small" />
        </div>
        <h1>{t('Admin console')}</h1>
        <p className="admin-muted">{t('Admin accounts only. Ordinary BioOne accounts cannot sign in here.')}</p>
        <label>{t('Username or email')}<input name="login" autoComplete="username" required autoFocus /></label>
        <label>{t('Password')}<input name="password" type="password" autoComplete="current-password" required /></label>
        {error && <p role="alert" className="admin-error">{error}</p>}
        <button type="submit" className="admin-btn admin-btn-primary" disabled={busy}>{busy ? t('Signing in…') : t('Sign in')}</button>
        {/* A full page load on purpose: the console's stylesheet should not follow the visitor back to the public site. */}
        <a href="/" className="admin-link"><ArrowLeft size={14} aria-hidden="true" /> {t('Back to site')}</a>
      </form>
    </main>
  )
}

/** A label that shows as a tooltip only when the rail is collapsed. */
function RailTip({ show, label, children }: { show: boolean; label: string; children: ReactElement<DOMAttributes<FocusableElement>, string> }) {
  if (!show) return children
  return (
    <TooltipTrigger delay={150}>
      <Focusable>{children}</Focusable>
      <Tooltip placement="right">{label}</Tooltip>
    </TooltipTrigger>
  )
}

/** /admin: standalone console, outside the public site shell. Every call is re-checked on the server. */
export function AdminPage() {
  const { t, language, setLanguage } = useAdminLanguage()
  const [me, setMe] = useState<Me | null | undefined>(undefined)
  const [view, setView] = useState<View>('overview')
  const [filter, setFilter] = useState<string | undefined>()
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem(COLLAPSE_KEY) === '1' } catch { return false }
  })

  useEffect(() => {
    document.title = `${t('Admin console')} | BioOne`
    let stale = false
    void call<Me>('GET', '/me').then(result => { if (!stale) setMe(result.ok ? result.data : null) })
    return () => { stale = true }
  }, [t])

  const toggleRail = useCallback(() => setCollapsed(value => {
    try { localStorage.setItem(COLLAPSE_KEY, value ? '0' : '1') } catch { /* still toggles for this visit */ }
    return !value
  }), [])

  // ⌘B / Ctrl+B collapses the sidebar, like most editors; 1-4 jump between sections when no field has focus.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const typing = event.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'b') {
        event.preventDefault()
        toggleRail()
      } else if (!typing && !event.metaKey && !event.ctrlKey && !event.altKey && /^[1-4]$/.test(event.key)) {
        setView(nav[Number(event.key) - 1].id)
        setFilter(undefined)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggleRail])

  const go: Go = useCallback((next, nextFilter) => { setView(next); setFilter(nextFilter) }, [])

  async function signOut() {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' })
    setMe(null)
  }

  if (me === undefined) return <main className="admin-login" aria-busy="true" />
  if (me === null) return <SignIn onSignedIn={setMe} />

  const current = nav.find(item => item.id === view)!
  return (
    <div className="admin-app">
      <aside className={`admin-side ${collapsed ? 'is-collapsed' : ''}`} aria-label={t('Admin console')}>
        <div className="admin-side-head">
          <a href="/" className="admin-brand" aria-label={t('Back to site')}>
            <span className="admin-brand-mark" aria-hidden="true">B1</span>
            <span className="admin-brand-text"><strong>BioOne</strong><small>{t('Admin console')}</small></span>
          </a>
          <RailTip show={collapsed} label={t('Expand sidebar')}>
            <button type="button" className="admin-icon-btn admin-collapse-btn" onClick={toggleRail} aria-label={t(collapsed ? 'Expand sidebar' : 'Collapse sidebar')} aria-expanded={!collapsed}>
              {collapsed ? <PanelLeftOpen size={17} aria-hidden="true" /> : <PanelLeftClose size={17} aria-hidden="true" />}
            </button>
          </RailTip>
        </div>
        <nav>
          {nav.map(({ id, label, icon: Icon }, index) => (
            <RailTip key={id} show={collapsed} label={`${t(label)} · ${index + 1}`}>
              <button type="button" className={`admin-nav-item ${view === id ? 'is-active' : ''}`} aria-current={view === id ? 'page' : undefined} aria-label={collapsed ? t(label) : undefined} onClick={() => go(id)}>
                <Icon size={18} aria-hidden="true" /><span className="admin-nav-label">{t(label)}</span>
              </button>
            </RailTip>
          ))}
        </nav>
        <div className="admin-side-foot">
          <div className="admin-side-tools">
            <ThemeToggle appearance={collapsed ? 'sidebar' : 'sidebar-segmented'} collapsed={collapsed} size="small" />
            <button type="button" className="admin-lang" onClick={() => setLanguage(language === 'mn' ? 'en' : 'mn')} aria-label={language === 'mn' ? 'Switch to English' : 'Монгол хэл рүү солих'}>{language === 'mn' ? 'EN' : 'МН'}</button>
          </div>
          <div className="admin-me">
            <span className="admin-avatar" aria-hidden="true">{initials(me.full_name)}</span>
            <span className="admin-me-text"><strong>{me.full_name}</strong><small>@{me.username}</small></span>
            <RailTip show={collapsed} label={t('Sign out')}>
              <button type="button" className="admin-icon-btn" onClick={() => void signOut()} aria-label={t('Sign out')}><LogOut size={16} aria-hidden="true" /></button>
            </RailTip>
          </div>
        </div>
      </aside>
      <main className="admin-main">
        <header className="admin-main-head">
          <div>
            <h1>{t(current.label)}</h1>
            <p>{t(current.hint)}</p>
          </div>
          <span className="admin-kbd" aria-hidden="true"><kbd>⌘</kbd><kbd>B</kbd> {t('sidebar')} · <kbd>1</kbd>–<kbd>4</kbd> {t('sections')}</span>
        </header>
        {view === 'overview' && <Overview go={go} />}
        {view === 'users' && <Users key={filter ?? 'all'} initialStatus={filter} />}
        {view === 'recognition' && <Tuning />}
        {view === 'activity' && <Activity key={filter ?? 'all'} initialFailures={filter === 'failure'} />}
      </main>
      {/* Phones: the sections move to a glass tab bar at the bottom, within thumb reach. */}
      <nav className="admin-tabbar" aria-label={t('Sections')}>
        {nav.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" className={`admin-tab ${view === id ? 'is-active' : ''}`} aria-current={view === id ? 'page' : undefined} onClick={() => go(id)}>
            <Icon size={20} aria-hidden="true" /><span>{t(label)}</span>
          </button>
        ))}
      </nav>
      <Toaster position="bottom-end" className="admin-toaster" />
    </div>
  )
}
