import { useState } from 'react'
import { Button, Glass } from 'glisse'
import { Hand, ScanFace, ShieldCheck, X } from 'lucide-react'
import { Navigate } from 'react-router-dom'
import { useLanguage } from '../../app/language'
import { PasswordInput } from '../../shared/PasswordInput'
import { refreshB1attendSession } from '../b1attend/data/auth'
import { api } from './api'
import { HttpError, useProfile } from './profileData'
import { FaceCapture } from './FaceCapture'
import { PalmCapture } from './PalmCapture'
import './register.css'
import './account.css'

type Modality = 'palm' | 'face'
const errorText: Record<string, string> = {
  bad_credentials: 'The password is not correct.',
  biometric_change_limit: 'Your palm and face can each be changed once a day. Try again later.',
  poor_quality: 'The images were too dark, flat or blurry. Try again with better light.',
  inconsistent_samples: 'The samples did not look like the same person. Hold still and try again.',
  palm_consent_required: 'Palm consent is required.',
  spoof_suspected: 'This looks like a photo or a screen. Show your real face to the camera.',
  liveness_model_unavailable: 'The liveness model is not available on the server.',
  face_consent_required: 'Face consent is required.',
  too_many_requests: 'Too many attempts. Wait a minute and try again.',
  login_required: 'Your sign-in has expired. Log in again.',
  network: 'The server could not be reached.',
}

/** /profile/biometrics: change the palm or face template of this BioOne account. It belongs to the account, not to B1Pay. */
export function ProfileBiometrics() {
  const { t, language } = useLanguage()
  const profile = useProfile()
  const bio = profile.data ?? null
  const [editing, setEditing] = useState<Modality | null>(null)
  const when = (iso: string) => new Date(iso).toLocaleString(language === 'mn' ? 'mn-MN' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })
  if (profile.error instanceof HttpError && profile.error.status === 401 && !profile.data) return <Navigate to="/login" replace />

  return (
    <>
        <header className="acct-title">
          <h1>{t('Biometrics and security')}</h1>
          <p>{t('Your palm and face are stored as templates, never as photos. Each one can be changed once a day.')}</p>
        </header>
        <div className="bio-grid">
          {(['palm', 'face'] as const).map(m => {
            const Icon = m === 'palm' ? Hand : ScanFace
            const enrolled = bio ? (m === 'palm' ? bio.palm_enrolled : bio.face_enrolled) : false
            const wait = bio?.biometric_next_change?.[m]
            const updated = bio?.biometric_updated_at?.[m]
            return (
              <section key={m} className="acct-card bio-card" aria-label={t(m === 'palm' ? 'Palm' : 'Face')}>
                <Glass className={`bio-icon${enrolled ? ' is-on' : ''}`} aria-hidden="true"><Icon size={30} strokeWidth={1.6} /></Glass>
                <h2>{t(m === 'palm' ? 'Palm' : 'Face')}</h2>
                {bio ? <span className={`acct-pill${enrolled ? ' is-ok' : ''}`}>{t(enrolled ? 'Enrolled' : 'Not enrolled')}</span> : <i className="acct-skel acct-skel-pill" />}
                <small>{updated ? `${t('Last updated')}: ${when(updated)}` : bio ? t('Not registered yet') : ''}</small>
                {wait && <small className="bio-wait">{t('You can change this again after')} {when(wait)}</small>}
                <Button size="lg" variant={enrolled ? 'glass' : 'filled'} disabled={!bio || Boolean(wait)} onClick={() => setEditing(m)}>
                  {t(enrolled ? 'Update' : 'Register')}
                </Button>
              </section>
            )
          })}
        </div>
        {editing && <Change modality={editing} onClose={() => setEditing(null)} onDone={() => { void profile.refetch(); void refreshB1attendSession() }} />}
        <p className="acct-fine"><ShieldCheck size={16} aria-hidden="true" /> {t('Templates are used only by the solutions you allowed.')}</p>
    </>
  )
}

function Change({ modality, onClose, onDone }: { modality: Modality; onClose: () => void; onDone: () => void }) {
  const { t } = useLanguage()
  const [step, setStep] = useState<'password' | 'capture' | 'saving' | 'done'>('password')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  async function unlock(e: React.FormEvent) {
    e.preventDefault()
    const response = await api('/api/auth/enroll-session', { password })
    if (response.ok) { setError(''); setStep('capture') } else setError(response.status === 401 ? 'bad_credentials' : response.code)
  }
  async function save(samples: string[]) {
    setStep('saving')
    const response = await api(`/api/biometric/${modality}/enroll`, { samples })
    if (response.ok) { setStep('done'); onDone() } else { setError(response.code); setAttempt(a => a + 1); setStep(response.code === 'biometric_change_limit' ? 'password' : 'capture') }
  }

  return (
    <section className="acct-card bio-change" aria-labelledby="bio-change-title">
      <div className="acct-card-head">
        <h2 id="bio-change-title">{t(modality === 'palm' ? 'Update palm' : 'Update face')}</h2>
        <button type="button" className="acct-iconbtn" onClick={onClose} aria-label={t('Close')}><X size={18} /></button>
      </div>
      {step === 'password' && (
        <form className="acct-form" onSubmit={e => void unlock(e)}>
          <p className="acct-fine">{t('Enter your account password again to change your biometrics.')}</p>
          <label className="register-field">{t('Password')}<PasswordInput autoComplete="current-password" required value={password} onChange={e => { setPassword(e.target.value); setError('') }} /></label>
          {error && <p className="form-error" role="alert">{t(errorText[error] ?? errorText.network)}</p>}
          <div className="actions"><button className="btn btn-primary" disabled={!password}>{t('Continue')}</button></div>
        </form>
      )}
      {step === 'capture' && (
        <div className="bio-capture">
          {error && <p className="form-error" role="alert">{t(errorText[error] ?? errorText.network)}</p>}
          {modality === 'palm'
            ? <PalmCapture key={attempt} needed={9} stages={3} onDone={s => void save(s)} onCancel={() => setAttempt(a => a + 1)} />
            : <FaceCapture key={attempt} needed={5} onDone={s => void save(s)} onCancel={() => setAttempt(a => a + 1)} />}
        </div>
      )}
      {step === 'saving' && <p className="acct-fine" role="status">{t('Saving…')}</p>}
      {step === 'done' && (
        <div className="acct-form"><p className="form-note form-note-ok" role="status">{t('Biometrics updated.')}</p>
          <div className="actions"><button type="button" className="btn btn-primary" onClick={onClose}>{t('Done')}</button></div></div>
      )}
    </section>
  )
}
