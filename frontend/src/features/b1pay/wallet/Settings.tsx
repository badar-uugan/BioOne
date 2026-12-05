import { useEffect, useState } from 'react'
import { LogOut, Moon, Sun } from 'lucide-react'
import { api } from '../../account/api'
import { PasswordInput } from '../../../shared/PasswordInput'
import { signOut } from '../data/accounts'
import { useB1payLanguage } from '../i18n'
import { useWalletContext } from './context'
import { usePayTheme } from './theme'

type Me = { username: string; services: string[]; palm_enrolled: boolean; face_enrolled?: boolean }

export function Settings() {
  const { t, language, setLanguage } = useB1payLanguage()
  const { session } = useWalletContext()
  const [theme, setTheme] = usePayTheme()
  const [me, setMe] = useState<Me | null>(null)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  useEffect(() => { void api<Me>('/api/auth/me').then(r => { if (r.ok) setMe(r.data) }) }, [])

  async function changePassword(e: React.FormEvent) {
    e.preventDefault()
    const r = await api('/api/auth/password', { current, new: next })
    if (r.ok) { setCurrent(''); setNext(''); setMsg({ ok: true, text: 'Password changed. Other devices were signed out.' }) }
    else setMsg({ ok: false, text: r.code === 'bad_credentials' ? 'Wrong password.' : r.code === 'invalid_input' ? 'Use at least 8 characters.' : 'Network error. Try again.' })
  }
  const services = me?.services ?? session.account.services
  return (
    <div className="pw-stack pw-narrow">
      <header className="pw-head"><h1>{t('Settings')}</h1></header>

      <section className="pw-card" aria-labelledby="profile-title">
        <h2 id="profile-title">{t('Personal information')}</h2>
        <dl className="pw-dl">
          <div><dt>{t('Name')}</dt><dd>{session.account.name}</dd></div>
          <div><dt>{t('Username')}</dt><dd>{me?.username ?? '…'}</dd></div>
          <div><dt>{t('Email')}</dt><dd>{session.account.email || '—'}</dd></div>
        </dl>
      </section>

      <section className="pw-card" aria-labelledby="account-title">
        <h2 id="account-title">{t('BioOne account')}</h2>
        <p className="pw-muted">{t('One BioOne account for every service. B1Pay does not create a second account.')}</p>
        <ul className="pw-status">
          {services.map(s => <li key={s}><i className="is-on" />{s === 'b1pay' ? 'B1Pay' : s === 'b1attend' ? 'B1Attend' : s}</li>)}
        </ul>
      </section>

      <section className="pw-card" aria-labelledby="pass-title">
        <h2 id="pass-title">{t('Change password')}</h2>
        <form className="pw-form" onSubmit={e => void changePassword(e)}>
          <label className="pw-field">{t('Current password')}<PasswordInput autoComplete="current-password" required value={current} onChange={e => { setCurrent(e.target.value); setMsg(null) }} /></label>
          <label className="pw-field">{t('New password')}<PasswordInput autoComplete="new-password" required minLength={8} value={next} onChange={e => { setNext(e.target.value); setMsg(null) }} /></label>
          {msg && <p className={msg.ok ? 'pw-note is-ok' : 'pw-error'} role="status">{t(msg.text)}</p>}
          <button className="pw-btn" disabled={!current || next.length < 8}>{t('Change password')}</button>
        </form>
      </section>

      <section className="pw-card" aria-labelledby="pref-title">
        <h2 id="pref-title">{t('Preferences')}</h2>
        <div className="pw-pref"><span>{t('Language')}</span>
          <div className="pw-seg" role="radiogroup" aria-label={t('Language')}>
            <button type="button" role="radio" aria-checked={language === 'mn'} onClick={() => setLanguage('mn')}>Монгол</button>
            <button type="button" role="radio" aria-checked={language === 'en'} onClick={() => setLanguage('en')}>English</button>
          </div></div>
        <div className="pw-pref"><span>{t('Appearance')}</span>
          <div className="pw-seg" role="radiogroup" aria-label={t('Appearance')}>
            <button type="button" role="radio" aria-checked={theme === 'light'} onClick={() => setTheme('light')}><Sun size={15} aria-hidden="true" />{t('Light')}</button>
            <button type="button" role="radio" aria-checked={theme === 'dark'} onClick={() => setTheme('dark')}><Moon size={15} aria-hidden="true" />{t('Dark')}</button>
          </div></div>
      </section>

      <button type="button" className="pw-btn is-ghost pw-signout" onClick={() => void signOut()}><LogOut size={16} aria-hidden="true" />{t('Sign out')}</button>
    </div>
  )
}
