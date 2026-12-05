import { useState } from 'react'
import { Hand, KeyRound, Lock, ScanFace, ShieldCheck } from 'lucide-react'
import { PasswordInput } from '../../../shared/PasswordInput'
import { useFormat } from '../format'
import { useB1payLanguage } from '../i18n'
import { useWalletContext } from './context'
import { EnrollFlow } from './EnrollFlow'
import { plainMoney } from './format'
import { Pill } from './ui'

const ERRORS: Record<string, string> = { bad_credentials: 'Wrong password.', pin_too_easy: 'Choose a PIN that is not a simple sequence.', network: 'Network error. Try again.' }

export function Biometrics() {
  const { t } = useB1payLanguage()
  const f = useFormat()
  const { wallet } = useWalletContext()
  const sec = wallet.view?.security
  const [enroll, setEnroll] = useState<'palm' | 'face' | null>(null)
  const [pin, setPin] = useState('')
  const [pinPass, setPinPass] = useState('')
  const [pinMsg, setPinMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [switchPass, setSwitchPass] = useState('')
  const [switchMsg, setSwitchMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function savePin(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    const r = await wallet.setPin(pin, pinPass)
    setBusy(false)
    if (r === 'ok') { setPin(''); setPinPass(''); setPinMsg({ ok: true, text: 'PIN saved.' }) } else setPinMsg({ ok: false, text: ERRORS[r] })
  }
  async function flip(enabled: boolean) {
    setBusy(true)
    const r = await wallet.setBiometricPayment(enabled, switchPass)
    setBusy(false)
    if (r === 'ok') { setSwitchPass(''); setSwitchMsg(null) } else setSwitchMsg(ERRORS[r])
  }
  const lockedUntil = sec?.locked_until

  return (
    <div className="pw-stack">
      <header className="pw-head"><h1>{t('Biometrics and security')}</h1><p>{t('Your palm and face are used only to pay at a B1Pay terminal.')}</p></header>
      {enroll && <EnrollFlow modality={enroll} onClose={() => setEnroll(null)} onDone={() => void wallet.reload()} />}

      <div className="pw-two">
        {(['palm', 'face'] as const).map(m => {
          const state = sec?.biometrics[m]
          const Icon = m === 'palm' ? Hand : ScanFace
          return (
            <section key={m} className="pw-card pw-bio">
              <span className="pw-txicon is-big"><Icon size={22} aria-hidden="true" /></span>
              <h2>{t(m === 'palm' ? 'Palm' : 'Face')}</h2>
              {state ? <Pill tone={state.enrolled ? 'ok' : 'bad'}>{t(state.enrolled ? 'Enrolled' : 'Not enrolled')}</Pill> : <i className="pw-skel pw-skel-line" />}
              <small>{state?.updated_at ? `${t('Last updated')}: ${f.dateTime(state.updated_at)}` : ''}</small>
              <button type="button" className="pw-btn is-ghost" onClick={() => setEnroll(m)}>{t(state?.enrolled ? 'Update' : 'Enroll')}</button>
            </section>
          )
        })}
      </div>

      <section className="pw-card" aria-labelledby="rules-title">
        <h2 id="rules-title"><ShieldCheck size={18} aria-hidden="true" />{t('How payments are verified')}</h2>
        {sec ? (
          <ul className="pw-rules">
            <li><strong>{t('Under {limit}').replace('{limit}', plainMoney(sec.pin_threshold))}</strong><span>{t('Palm + face')}</span></li>
            <li><strong>{t('{limit} and above').replace('{limit}', plainMoney(sec.pin_threshold))}</strong><span>{t('Palm + face + PIN')}</span></li>
          </ul>
        ) : <i className="pw-skel pw-skel-row" />}
        <p className="pw-fine">{t('Several small payments in a short time can also ask for your PIN. After 3 wrong PINs payments are locked for a few minutes.')}</p>
        {lockedUntil && <p className="pw-note is-bad" role="status"><Lock size={16} aria-hidden="true" />{t('Payments are locked until')} {f.time(lockedUntil)}</p>}
      </section>

      <section className="pw-card" aria-labelledby="switch-title">
        <div className="pw-card-head"><h2 id="switch-title">{t('Biometric payment')}</h2>
          {sec && <Pill tone={sec.biometric_payment_enabled ? 'ok' : 'bad'}>{t(sec.biometric_payment_enabled ? 'On' : 'Paused')}</Pill>}</div>
        <p className="pw-muted">{t('Pause biometric payment if you lose trust in a terminal or will not use it for a while. Nobody can pay with your palm and face while it is paused.')}</p>
        <form className="pw-inline" onSubmit={e => { e.preventDefault(); if (sec) void flip(!sec.biometric_payment_enabled) }}>
          <label className="pw-field">{t('Account password')}<PasswordInput autoComplete="current-password" required value={switchPass} onChange={e => { setSwitchPass(e.target.value); setSwitchMsg(null) }} /></label>
          <button className="pw-btn is-ghost" disabled={busy || !sec}>{t(sec?.biometric_payment_enabled === false ? 'Resume biometric payment' : 'Pause biometric payment')}</button>
        </form>
        {switchMsg && <p className="pw-error" role="alert">{t(switchMsg)}</p>}
      </section>

      <section className="pw-card" aria-labelledby="pin-title">
        <div className="pw-card-head"><h2 id="pin-title"><KeyRound size={18} aria-hidden="true" />{t(sec?.pin_set ? 'Change payment PIN' : 'Create payment PIN')}</h2></div>
        <form className="pw-inline" onSubmit={e => void savePin(e)}>
          <label className="pw-field">{t('New 4-digit PIN')}
            <input type="password" inputMode="numeric" autoComplete="off" maxLength={4} required value={pin} onChange={e => { setPin(e.target.value.replace(/\D/g, '').slice(0, 4)); setPinMsg(null) }} /></label>
          <label className="pw-field">{t('Account password')}<PasswordInput autoComplete="current-password" required value={pinPass} onChange={e => { setPinPass(e.target.value); setPinMsg(null) }} /></label>
          <button className="pw-btn" disabled={busy || pin.length !== 4 || !pinPass}>{t('Save PIN')}</button>
        </form>
        {pinMsg && <p className={pinMsg.ok ? 'pw-note is-ok' : 'pw-error'} role="status">{t(pinMsg.text)}</p>}
      </section>
    </div>
  )
}
