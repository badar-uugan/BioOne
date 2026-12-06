import { Button } from 'glisse'
import { useState } from 'react'
import { Hand, KeyRound, Lock, Power, ScanFace, ShieldCheck } from 'lucide-react'
import { PasswordInput } from '../../../shared/PasswordInput'
import { useFormat } from '../format'
import { useB1payLanguage } from '../i18n'
import { useWalletContext } from './context'
import { EnrollFlow } from './EnrollFlow'
import { plainMoney } from './format'
import { Pill, GlassCard } from './ui'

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
  const [openSwitch, setOpenSwitch] = useState(false)
  const [openPin, setOpenPin] = useState(false)

  async function savePin(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    const r = await wallet.setPin(pin, pinPass)
    setBusy(false)
    if (r === 'ok') { setPin(''); setPinPass(''); setOpenPin(false); setPinMsg({ ok: true, text: 'PIN saved.' }) } else setPinMsg({ ok: false, text: ERRORS[r] })
  }
  async function flip(enabled: boolean) {
    setBusy(true)
    const r = await wallet.setBiometricPayment(enabled, switchPass)
    setBusy(false)
    if (r === 'ok') { setSwitchPass(''); setSwitchMsg(null); setOpenSwitch(false) } else setSwitchMsg(ERRORS[r])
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
            <GlassCard key={m} className="pw-card pw-bio">
              <GlassCard className={`pw-txicon is-big${state?.enrolled ? ' is-in' : ''}`}><Icon size={30} strokeWidth={1.6} aria-hidden="true" /></GlassCard>
              <h2>{t(m === 'palm' ? 'Palm' : 'Face')}</h2>
              {state ? <Pill tone={state.enrolled ? 'ok' : 'bad'}>{t(state.enrolled ? 'Enrolled' : 'Not enrolled')}</Pill> : <i className="pw-skel pw-skel-line" />}
              <small>{state?.updated_at ? `${t('Last updated')}: ${f.dateTime(state.updated_at)}` : ''}</small>
              <Button size="lg" variant={state?.enrolled ? 'glass' : 'filled'} onClick={() => setEnroll(m)}>{t(state?.enrolled ? 'Update' : 'Enroll')}</Button>
            </GlassCard>
          )
        })}
      </div>

      <GlassCard className="pw-card" aria-labelledby="rules-title">
        <h2 id="rules-title"><ShieldCheck size={18} aria-hidden="true" />{t('How payments are verified')}</h2>
        {sec ? (
          <ul className="pw-rules">
            <li><strong>{t('Under {limit}').replace('{limit}', plainMoney(sec.pin_threshold))}</strong><span>{t('Palm + face')}</span></li>
            <li><strong>{t('{limit} and above').replace('{limit}', plainMoney(sec.pin_threshold))}</strong><span>{t('Palm + face + PIN')}</span></li>
          </ul>
        ) : <i className="pw-skel pw-skel-row" />}
        <p className="pw-fine">{t('Several small payments in a short time can also ask for your PIN. After 3 wrong PINs payments are locked for a few minutes.')}</p>
        {lockedUntil && <p className="pw-note is-bad" role="status"><Lock size={16} aria-hidden="true" />{t('Payments are locked until')} {f.time(lockedUntil)}</p>}
      </GlassCard>

      <GlassCard className="pw-card pw-collapse" aria-labelledby="switch-title">
        <div className="pw-set-row is-first">
          <span className="pw-set-label"><Power size={18} aria-hidden="true" /><span id="switch-title">{t('Biometric payment')}<small className="pw-fine">{t('Pause it while you are not using it.')}</small></span></span>
          <span className="pw-set-end">
            {sec && <Pill tone={sec.biometric_payment_enabled ? 'ok' : 'bad'}>{t(sec.biometric_payment_enabled ? 'On' : 'Paused')}</Pill>}
            {!openSwitch && <Button type="button" size="lg" disabled={!sec} aria-expanded={false} aria-controls="switch-form" onClick={() => { setOpenSwitch(true); setSwitchMsg(null) }}>{t(sec?.biometric_payment_enabled === false ? 'Resume biometric payment' : 'Pause biometric payment')}</Button>}
          </span>
        </div>
        {openSwitch && (
          <form id="switch-form" className="pw-form pw-reveal-form" onSubmit={e => { e.preventDefault(); if (sec) void flip(!sec.biometric_payment_enabled) }}>
            <label className="pw-field">{t('Account password')}<PasswordInput autoFocus autoComplete="current-password" required value={switchPass} onChange={e => { setSwitchPass(e.target.value); setSwitchMsg(null) }} /></label>
            {switchMsg && <p className="pw-error" role="alert">{t(switchMsg)}</p>}
            <div className="pw-reveal-actions">
              <Button type="button" size="lg" onClick={() => { setOpenSwitch(false); setSwitchPass(''); setSwitchMsg(null) }}>{t('Cancel')}</Button>
              <Button type="submit" size="lg" variant="filled" disabled={busy || !sec || !switchPass}>{t(sec?.biometric_payment_enabled === false ? 'Resume biometric payment' : 'Pause biometric payment')}</Button>
            </div>
          </form>
        )}
      </GlassCard>

      <GlassCard className="pw-card pw-collapse" aria-labelledby="pin-title">
        <div className="pw-set-row is-first">
          <span className="pw-set-label"><KeyRound size={18} aria-hidden="true" /><span id="pin-title">{t('Payment PIN')}<small className="pw-fine">{sec?.pin_set ? '••••' : t('Not set')}</small></span></span>
          {!openPin && <Button type="button" size="lg" disabled={!sec} aria-expanded={false} aria-controls="pin-form" onClick={() => { setOpenPin(true); setPinMsg(null) }}>{t(sec?.pin_set ? 'Change payment PIN' : 'Create payment PIN')}</Button>}
        </div>
        {pinMsg?.ok && !openPin && <p className="pw-note is-ok" role="status">{t(pinMsg.text)}</p>}
        {openPin && (
          <form id="pin-form" className="pw-form pw-reveal-form" onSubmit={e => void savePin(e)}>
            <label className="pw-field">{t('New 4-digit PIN')}
              <input autoFocus type="password" inputMode="numeric" autoComplete="off" maxLength={4} required value={pin} onChange={e => { setPin(e.target.value.replace(/\D/g, '').slice(0, 4)); setPinMsg(null) }} /></label>
            <label className="pw-field">{t('Account password')}<PasswordInput autoComplete="current-password" required value={pinPass} onChange={e => { setPinPass(e.target.value); setPinMsg(null) }} /></label>
            {pinMsg && !pinMsg.ok && <p className="pw-error" role="alert">{t(pinMsg.text)}</p>}
            <div className="pw-reveal-actions">
              <Button type="button" size="lg" onClick={() => { setOpenPin(false); setPin(''); setPinPass(''); setPinMsg(null) }}>{t('Cancel')}</Button>
              <Button type="submit" size="lg" variant="filled" disabled={busy || pin.length !== 4 || !pinPass}>{t('Save PIN')}</Button>
            </div>
          </form>
        )}
      </GlassCard>
    </div>
  )
}
