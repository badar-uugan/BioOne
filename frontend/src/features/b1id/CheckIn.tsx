import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Camera, CameraOff, Check, Hand, MousePointerClick, ScanFace, X } from 'lucide-react'
import { useB1idLanguage as useLanguage } from './i18n'
import type { Course, Method, Student } from './data/mock'
import { checkIn, openSessionFor, useSessions, type CheckInResult } from './data/store'
import { useFormat } from './format'
import { StatusPill } from './ui'
import { useCamera } from './useCamera'

type Phase = 'choose' | 'camera' | 'matching' | 'done'

const methods: { key: Exclude<Method, 'manual'>; label: string; text: string; icon: typeof Hand }[] = [
  { key: 'palm', label: 'Palm', text: 'Hold your open palm in the frame.', icon: Hand },
  { key: 'face', label: 'Face', text: 'Look at the camera inside the oval.', icon: ScanFace },
  { key: 'demo', label: 'Demo check-in', text: 'No camera. Simulates a successful match.', icon: MousePointerClick },
]

const resultMessages: Record<Exclude<CheckInResult, 'ok'>, string> = {
  already: 'You are already checked in for this session.',
  closed: 'Check-in closed before your scan finished.',
  'not-enrolled': 'You are not on this class roster.',
}

export function CheckIn({ course, student, onClose }: { course: Course; student: Student; onClose: () => void }) {
  const { t } = useLanguage()
  const format = useFormat()
  const sessions = useSessions()
  const { state: cameraState, start: startCamera, stop: stopCamera, attach } = useCamera()
  const [phase, setPhase] = useState<Phase>('camera')
  const [method, setMethod] = useState<Exclude<Method, 'manual'>>('palm')
  const [result, setResult] = useState<CheckInResult | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const open = openSessionFor(sessions, course.id)
  const record = open?.records[student.id]

  useEffect(() => () => window.clearTimeout(timer.current), [])

  function choose(next: Exclude<Method, 'manual'>) {
    setMethod(next)
    setResult(null)
    if (next === 'demo') {
      stopCamera()
      setPhase('choose')
    } else setPhase('camera')
  }

  function scan() {
    setPhase('matching')
    // Simulated recognition: the selected demo student is treated as the match.
    timer.current = window.setTimeout(() => {
      setResult(checkIn(course.id, student.id, method))
      stopCamera()
      setPhase('done')
    }, method === 'demo' ? 900 : 1600)
  }

  const showVideo = method !== 'demo' && (phase === 'camera' || phase === 'matching')

  return (
    <section className="service-panel attendance-panel b1id-checkin" aria-labelledby="checkin-title">
      <div className="panel-bar">
        <span>{course.code}</span>
        <button type="button" className="b1id-icon-btn" aria-label={t('Close')} onClick={() => { stopCamera(); onClose() }}><X size={18} /></button>
      </div>
      <div className="panel-body">
        <h2 id="checkin-title">{t(course.title)}</h2>
        <p className="b1id-hint">{student.name} · {student.id}</p>

        <AnimatePresence mode="wait" initial={false}>
          {phase === 'done' ? (
            <motion.div key="done" className="b1id-result" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="status">
              {result === 'ok' && record ? (
                <>
                  <motion.span className="b1id-success" initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 16 }}>
                    <Check size={34} strokeWidth={2.4} aria-hidden="true" />
                  </motion.span>
                  <strong>{t('Checked in')}</strong>
                  <p>{format.time(record.at)} · <StatusPill status={record.status} /></p>
                  <small>{t('Simulated match. No image was sent or stored.')}</small>
                </>
              ) : (
                <>
                  <span className="b1id-success is-warn"><X size={30} aria-hidden="true" /></span>
                  <strong>{t('Not checked in')}</strong>
                  <p>{t(resultMessages[(result ?? 'closed') as Exclude<CheckInResult, 'ok'>])}</p>
                </>
              )}
              <button type="button" className="b1id-btn is-outline" onClick={onClose}>{t('Done')}</button>
            </motion.div>
          ) : (
            <motion.div key="flow" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              {!open && <p className="amount-error b1id-warn" role="alert">{t('Check-in is not open for this class.')}</p>}
              <div className="b1id-methods" role="radiogroup" aria-label={t('Check-in method')}>
                {methods.map(({ key, label, text, icon: Icon }) => (
                  <button key={key} type="button" role="radio" aria-checked={method === key} disabled={phase === 'matching'} onClick={() => choose(key)}>
                    <Icon size={20} aria-hidden="true" />
                    <strong>{t(label)}</strong>
                    <small>{t(text)}</small>
                  </button>
                ))}
              </div>

              {showVideo && (
                <div className={`b1id-camera is-${method}${phase === 'matching' ? ' is-scanning' : ''}`}>
                  <video ref={attach} muted playsInline aria-label={t('Camera preview')} />
                  {cameraState !== 'on' && (
                    <div className="b1id-camera-idle">
                      {cameraState === 'denied' || cameraState === 'unavailable' ? (
                        <>
                          <CameraOff size={28} aria-hidden="true" />
                          <p>{t(cameraState === 'denied' ? 'Camera permission was denied.' : 'No camera is available on this device.')}</p>
                          <button type="button" className="b1id-btn is-outline" onClick={() => choose('demo')}>{t('Use demo check-in')}</button>
                        </>
                      ) : (
                        <>
                          <Camera size={28} aria-hidden="true" />
                          <p>{t('The camera preview stays on this device. Nothing is uploaded.')}</p>
                          <button type="button" className="b1id-btn" disabled={cameraState === 'starting'} onClick={() => void startCamera()}>
                            {t(cameraState === 'starting' ? 'Starting camera…' : 'Turn on camera')}
                          </button>
                        </>
                      )}
                    </div>
                  )}
                  {cameraState === 'on' && <span className="b1id-guide" aria-hidden="true" />}
                  {phase === 'matching' && <span className="b1id-scanline" aria-hidden="true" />}
                </div>
              )}

              {phase === 'matching' && <p className="b1id-hint" role="status">{t('Matching…')}</p>}

              <button
                type="button"
                className="panel-action"
                disabled={!open || phase === 'matching' || (method !== 'demo' && cameraState !== 'on')}
                onClick={scan}
              >
                {t(method === 'demo' ? 'Check in with demo' : method === 'palm' ? 'Scan palm' : 'Scan face')}
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <p className="panel-foot">{t('Recognition is simulated until the B1ID model is connected.')}</p>
    </section>
  )
}
