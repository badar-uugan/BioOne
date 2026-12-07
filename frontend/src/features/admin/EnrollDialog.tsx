import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { FaceCapture } from '../account/FaceCapture'
import { PalmCapture } from '../account/PalmCapture'
import '../account/register.css'
import { call } from './api'
import { useAdminLanguage } from './i18n'

/** Camera capture on someone's behalf. The admin must confirm the person is present and consents; the server records it. */
export function EnrollDialog({ userId, modality, onClose, onSaved }: { userId: string; modality: 'palm' | 'face'; onClose: () => void; onSaved: () => void }) {
  const { t, reason } = useAdminLanguage()
  const [consent, setConsent] = useState(false)
  const [started, setStarted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [saved, setSaved] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const node = dialog.current
    if (node && !node.open) node.showModal()
    // No close() in cleanup: StrictMode re-runs effects, and close() fires onClose, which would unmount the dialog.
  }, [])

  async function submit(samples: string[]) {
    setBusy(true)
    setError('')
    const result = await call('POST', `/users/${userId}/biometric/${modality}`, { samples, consent_confirmed: consent })
    setBusy(false)
    if (!result.ok) {
      setError(reason(result.code))
      setAttempt(n => n + 1)
      return
    }
    setSaved(true)
    onSaved()
  }

  return (
    <dialog ref={dialog} className="admin-dialog" onClose={onClose} aria-labelledby="enroll-title">
      <header>
        <h2 id="enroll-title">{t(modality === 'palm' ? 'Register palm' : 'Register face')}</h2>
        <button type="button" className="admin-icon-btn" onClick={onClose} aria-label={t('Close')}><X size={18} aria-hidden="true" /></button>
      </header>
      {saved ? (
        <div className="admin-dialog-body">
          <p role="status" className="admin-ok">{t('Template saved.')}</p>
          <button type="button" className="admin-btn" onClick={onClose}>{t('Close')}</button>
        </div>
      ) : !started ? (
        <div className="admin-dialog-body">
          <label className="admin-check">
            <input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} />
            <span>{t('The person is here and agrees to this biometric being enrolled for their services.')}</span>
          </label>
          <div className="admin-actions">
            <button type="button" className="admin-btn admin-btn-primary" disabled={!consent} onClick={() => setStarted(true)}>{t('Start camera')}</button>
            <button type="button" className="admin-btn" onClick={onClose}>{t('Cancel')}</button>
          </div>
        </div>
      ) : (
        <div className="admin-dialog-body">
          {error && <p role="alert" className="admin-error">{error}</p>}
          <div className="registration admin-capture">
            {busy
              ? <p>{t('Saving…')}</p>
              : modality === 'palm'
                ? <PalmCapture key={attempt} needed={9} stages={3} onDone={samples => void submit(samples)} onCancel={() => setAttempt(n => n + 1)} />
                : <FaceCapture key={attempt} needed={5} onDone={samples => void submit(samples)} onCancel={() => setAttempt(n => n + 1)} />}
          </div>
        </div>
      )}
    </dialog>
  )
}
