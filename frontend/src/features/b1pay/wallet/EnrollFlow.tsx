import { useState } from 'react'
import { X } from 'lucide-react'
import { api } from '../../account/api'
import { FaceCapture } from '../../account/FaceCapture'
import { PalmCapture } from '../../account/PalmCapture'
import { PasswordInput } from '../../../shared/PasswordInput'
import { useB1payLanguage } from '../i18n'
import { GlassCard } from './ui'

/**
 * Replaces the palm or face template of the signed-in customer. Asks for the password first (same short enrollment
 * session the registration page uses); the camera frames stay in the browser, only the crops or JPEGs are sent.
 */
export function EnrollFlow({ modality, onClose, onDone }: { modality: 'palm' | 'face'; onClose: () => void; onDone: () => void }) {
  const { t } = useB1payLanguage()
  const [step, setStep] = useState<'password' | 'capture' | 'saving' | 'done'>('password')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  async function unlock(e: React.FormEvent) {
    e.preventDefault()
    const r = await api('/api/auth/enroll-session', { password })
    if (r.ok) { setError(''); setStep('capture') } else setError(r.code)
  }
  async function save(samples: string[]) {
    setStep('saving')
    const r = await api(`/api/biometric/${modality}/enroll`, { samples })
    if (r.ok) { setStep('done'); onDone() } else { setError(r.code); setAttempt(a => a + 1); setStep('capture') }
  }
  return (
    <GlassCard className="pw-card pw-enroll" aria-labelledby="enroll-title">
      <div className="pw-card-head"><h2 id="enroll-title">{t(modality === 'palm' ? 'Update palm' : 'Update face')}</h2>
        <button type="button" className="pw-iconbtn" onClick={onClose} aria-label={t('Close')}><X size={18} /></button></div>
      {step === 'password' && (
        <form className="pw-form" onSubmit={e => void unlock(e)}>
          <p className="pw-muted">{t('Enter your account password again to change your biometrics.')}</p>
          <label className="pw-field">{t('Password')}<PasswordInput autoComplete="current-password" required value={password} onChange={e => { setPassword(e.target.value); setError('') }} /></label>
          {error && <p className="pw-error" role="alert">{t(error)}</p>}
          <button className="pw-btn">{t('Continue')}</button>
        </form>
      )}
      {step === 'capture' && (
        <div className="pw-capture">
          {error && <p className="pw-error" role="alert">{t(error)}</p>}
          {modality === 'palm'
            ? <PalmCapture key={attempt} needed={9} stages={3} onDone={s => void save(s)} onCancel={() => setAttempt(a => a + 1)} />
            : <FaceCapture key={attempt} needed={5} onDone={s => void save(s)} onCancel={() => setAttempt(a => a + 1)} />}
        </div>
      )}
      {step === 'saving' && <p className="pw-muted" role="status">{t('Saving…')}</p>}
      {step === 'done' && (<><p className="pw-note is-ok" role="status">{t('Biometrics updated.')}</p><button className="pw-btn" onClick={onClose}>{t('Done')}</button></>)}
    </GlassCard>
  )
}
