import { useEffect, useState } from 'react'
import { Globe, KeyRound, LogOut, Moon, Sparkles, Sun, SunMoon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button, SegmentedControl } from 'glisse'
import { api } from '../../account/api'
import { PasswordInput } from '../../../shared/PasswordInput'
import { signOut } from '../data/accounts'
import { useB1payLanguage } from '../i18n'
import { useWalletContext } from './context'
import { AURORA, AURORA_CHOICES, useAurora, usePayTheme, type PayTheme } from './theme'
import { GlassCard } from './ui'

type Me = { username: string; services: string[]; palm_enrolled: boolean; face_enrolled?: boolean }

const SERVICE_NAME: Record<string, string> = { b1pay: 'B1Pay', b1attend: 'B1Attend' }

export function Settings() {
  const { t, language, setLanguage } = useB1payLanguage()
  const { session } = useWalletContext()
  const [theme, setTheme] = usePayTheme()
  const [aurora, setAurora] = useAurora()
  const [me, setMe] = useState<Me | null>(null)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [open, setOpen] = useState(false)
  function closeForm() { setOpen(false); setCurrent(''); setNext(''); setMsg(null) }
  useEffect(() => { void api<Me>('/api/auth/me').then(r => { if (r.ok) setMe(r.data) }) }, [])

  async function changePassword(e: React.FormEvent) {
    e.preventDefault()
    const r = await api('/api/auth/password', { current, new: next })
    if (r.ok) { setCurrent(''); setNext(''); setOpen(false); setMsg({ ok: true, text: 'Password changed. Other devices were signed out.' }) }
    else setMsg({ ok: false, text: r.code === 'bad_credentials' ? 'Wrong password.' : r.code === 'invalid_input' ? 'Use at least 8 characters.' : 'Network error. Try again.' })
  }
  const services = me?.services ?? session.account.services
  const initials = session.account.name.split(/\s+/).map(p => p[0]).slice(0, 2).join('').toUpperCase()
  return (
    <div className="pw-stack pw-settings">
      <header className="pw-head"><h1>{t('Settings')}</h1></header>

      <GlassCard className="pw-card pw-profile" aria-labelledby="profile-title">
        <GlassCard className="pw-avatar-lg" tint="#2f6bff" aria-hidden="true">{initials || '·'}</GlassCard>
        <h2 id="profile-title">{session.account.name}</h2>
        <ul className="pw-svcs" aria-label={t('BioOne account')}>
          {services.map(s => <li key={s}><i aria-hidden="true" />{SERVICE_NAME[s] ?? s}</li>)}
        </ul>
        <ul className="pw-svcs is-bio" aria-label={t('Biometric payment')}>
          <li className={me?.palm_enrolled ? undefined : 'is-off'}><i aria-hidden="true" />Palm · {t(me?.palm_enrolled ? 'Active' : 'Not enrolled')}</li>
          <li className={me?.face_enrolled ? undefined : 'is-off'}><i aria-hidden="true" />Face · {t(me?.face_enrolled ? 'Active' : 'Not enrolled')}</li>
        </ul>
        <dl className="pw-dl">
          <div><dt>{t('Username')}</dt><dd>{me?.username ?? '…'}</dd></div>
          <div><dt>{t('Email')}</dt><dd>{session.account.email || '—'}</dd></div>
        </dl>
        <p className="pw-fine">{t('One BioOne account for every service. B1Pay does not create a second account.')}</p>
        <Link className="pw-link" to="/b1pay/biometrics">{t('Manage')} →</Link>
      </GlassCard>

      <div className="pw-set-main">

      <GlassCard className="pw-card pw-prefs" aria-labelledby="pref-title">
        <h2 id="pref-title">{t('Preferences')}</h2>
        <div className="pw-set-row">
          <span className="pw-set-label"><Globe size={18} aria-hidden="true" />{t('Language')}</span>
          <SegmentedControl size="lg" aria-label={t('Language')} value={language} onValueChange={v => setLanguage(v as 'mn' | 'en')}
            items={[{ value: 'mn', label: 'Монгол' }, { value: 'en', label: 'English' }]} />
        </div>
        <div className="pw-set-row">
          <span className="pw-set-label"><SunMoon size={18} aria-hidden="true" />{t('Appearance')}</span>
          <SegmentedControl size="lg" aria-label={t('Appearance')} value={theme} onValueChange={v => setTheme(v as PayTheme)}
            items={[
              { value: 'light', label: <span className="pw-seg-item"><Sun size={15} aria-hidden="true" />{t('Light')}</span> },
              { value: 'dark', label: <span className="pw-seg-item"><Moon size={15} aria-hidden="true" />{t('Dark')}</span> },
            ]} />
        </div>
        <div className="pw-set-row is-stack">
          <span className="pw-set-label"><Sparkles size={18} aria-hidden="true" /><span>{t('Background animation')}<small className="pw-fine">{t('Pick the colour of the animated background, or turn it off.')}</small></span></span>
          <div className="pw-swatches" role="radiogroup" aria-label={t('Background animation')}>
            {AURORA_CHOICES.map(choice => (
              <button key={choice} type="button" role="radio" aria-checked={aurora === choice} onClick={() => setAurora(choice)}>
                <i className={choice === 'off' ? 'is-off' : undefined} style={choice === 'off' ? undefined : { background: AURORA[choice].swatch }} aria-hidden="true" />
                {t(choice === 'off' ? 'Off' : AURORA[choice].label)}
              </button>
            ))}
          </div>
        </div>
      </GlassCard>

      <GlassCard className="pw-card pw-collapse" aria-labelledby="pass-title">
        <div className="pw-set-row is-first">
          <span className="pw-set-label"><KeyRound size={18} aria-hidden="true" /><span id="pass-title">{t('Password')}<small className="pw-fine">••••••••</small></span></span>
          {!open && <Button type="button" size="lg" aria-expanded={false} aria-controls="pass-form" onClick={() => { setOpen(true); setMsg(null) }}>{t('Change password')}</Button>}
        </div>
        {msg?.ok && !open && <p className="pw-note is-ok" role="status">{t(msg.text)}</p>}
        {open && (
          <form id="pass-form" className="pw-form pw-reveal-form" onSubmit={e => void changePassword(e)}>
            <label className="pw-field">{t('Current password')}<PasswordInput autoFocus autoComplete="current-password" required value={current} onChange={e => { setCurrent(e.target.value); setMsg(null) }} /></label>
            <label className="pw-field">{t('New password')}<PasswordInput autoComplete="new-password" required minLength={8} value={next} onChange={e => { setNext(e.target.value); setMsg(null) }} /><small className="pw-fine">{t('Use at least 8 characters.')}</small></label>
            {msg && !msg.ok && <p className="pw-error" role="alert">{t(msg.text)}</p>}
            <div className="pw-reveal-actions">
              <Button type="button" size="lg" onClick={closeForm}>{t('Cancel')}</Button>
              <Button type="submit" size="lg" variant="filled" disabled={!current || next.length < 8}>{t('Change password')}</Button>
            </div>
          </form>
        )}
      </GlassCard>

      <Button type="button" size="lg" destructive icon={<LogOut size={16} aria-hidden="true" />} className="pw-signout" onClick={() => void signOut()}>{t('Sign out')}</Button>
      </div>
    </div>
  )
}
