import { useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Camera, CheckCircle2, RotateCcw, ScanFace, TriangleAlert } from 'lucide-react'
import { useLanguage } from '../../app/language'
import { useEnrollCamera } from './faceCamera'

const tips = ['Look straight at the camera.', 'Remove sunglasses or a mask.', 'Keep your face inside the oval with even light.']
const issueText = {
  dark: 'Too dark. Move to a brighter place and retake.',
  bright: 'Too bright. Avoid direct light behind or on the camera.',
  blurry: 'Image is blurry. Hold still and retake.',
}

// DEMO: the backend has no face model or /api/biometric/face endpoint yet, so the frame is
// checked for basic quality and shown back, then dropped. Nothing is uploaded or stored.
export function FaceCapture({ done, onDone, onRetake }: { done: boolean; onDone: () => void; onRetake: () => void }) {
  const { t } = useLanguage()
  const reduce = useReducedMotion()
  const { state, start, stop, attach, grab } = useEnrollCamera()
  const [scanning, setScanning] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [preview, setPreview] = useState<string | null>(null)

  useEffect(() => { if (done) stop() }, [done, stop])

  async function capture() {
    setProblem(null)
    setScanning(true)
    await new Promise(r => setTimeout(r, reduce ? 200 : 1400))
    const frame = await grab()
    setScanning(false)
    if (!frame) return setProblem('Camera frame not ready. Try again.')
    if (frame.quality.issue) return setProblem(issueText[frame.quality.issue])
    setPreview(frame.preview)
    onDone()
  }

  const blocked = state === 'denied' || state === 'unavailable'
  const shown = done && preview

  return (
    <div className="fcap">
      <div className={`fcap-stage${scanning ? ' is-scanning' : ''}`}>
        <AnimatePresence mode="wait">
          {shown ? (
            <motion.div key="done" className="fcap-layer" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
              <img src={preview} alt="" />
              <motion.span className="fcap-badge" initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 18, delay: 0.1 }}>
                <CheckCircle2 size={20} aria-hidden="true" /> {t('Face captured')}
              </motion.span>
            </motion.div>
          ) : state === 'on' || state === 'starting' ? (
            <motion.div key="live" className="fcap-layer" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <video ref={attach} playsInline muted aria-label={t('Camera preview')} />
              <svg className="fcap-guide" viewBox="0 0 400 250" aria-hidden="true" preserveAspectRatio="xMidYMid meet">
                <ellipse cx="200" cy="122" rx="66" ry="90" />
              </svg>
              {scanning && <span className="fcap-scanline" aria-hidden="true" />}
            </motion.div>
          ) : (
            <motion.div key="idle" className="fcap-layer fcap-idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <ScanFace size={54} strokeWidth={1.3} aria-hidden="true" />
              <p>{t('Face enrollment')}</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <ul className="fcap-tips">{tips.map(tip => <li key={tip}>{t(tip)}</li>)}</ul>
      <p className="register-note">{t('Demo: the face model is not connected to the server yet, so this step checks the camera image but does not save a face template.')}</p>

      <div aria-live="polite">
        {problem && <p className="register-error"><TriangleAlert size={16} aria-hidden="true" /> {t(problem)}</p>}
        {blocked && <p className="register-error"><TriangleAlert size={16} aria-hidden="true" /> {t(state === 'denied' ? 'Camera permission was denied. Allow it in the browser address bar and try again.' : 'No camera found on this device.')}</p>}
        {scanning && <p className="fcap-status">{t('Scanning… hold still')}</p>}
      </div>

      <div className="fcap-actions">
        {done ? (
          <button type="button" className="btn btn-secondary" onClick={() => { setPreview(null); onRetake(); void start() }}>
            <RotateCcw size={16} aria-hidden="true" /> {t('Retake')}
          </button>
        ) : state === 'on' ? (
          <button type="button" className="btn btn-primary" disabled={scanning} onClick={() => void capture()}>
            <Camera size={16} aria-hidden="true" /> {t(scanning ? 'Scanning…' : 'Capture')}
          </button>
        ) : (
          <button type="button" className="btn btn-primary" disabled={state === 'starting'} onClick={() => void start()}>
            <Camera size={16} aria-hidden="true" /> {t(state === 'starting' ? 'Opening camera…' : blocked ? 'Try camera again' : 'Open camera')}
          </button>
        )}
        {!done && blocked && <button type="button" className="btn btn-secondary" onClick={onDone}>{t('Skip for now (demo)')}</button>}
      </div>
    </div>
  )
}
