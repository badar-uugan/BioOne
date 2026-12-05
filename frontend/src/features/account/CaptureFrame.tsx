import type { ReactNode, RefObject } from 'react'
import { Check, Hand, ScanFace, VideoOff } from 'lucide-react'
import { useLanguage } from '../../app/language'
import './capture.css'

const TICKS = 72

/** What the ring shows: starting up, waiting for a palm or face, collecting, or asking the person to adjust. */
export type CaptureTone = 'loading' | 'searching' | 'collecting' | 'adjust'

/**
 * Shared look for palm and face capture, in the spirit of Face ID enrollment: a round viewfinder inside a ring of
 * ticks that light up as samples are collected, one line of guidance underneath, and a quiet text button.
 */
export function CaptureFrame({ video, overlay, kind, tone, progress, hint, detail, steps, step = 0, action, onAction }: {
  video: RefObject<HTMLVideoElement | null>
  overlay: RefObject<HTMLCanvasElement | null>
  kind: 'palm' | 'face'
  tone: CaptureTone
  progress: number
  hint: string
  detail?: string
  steps?: string[]
  step?: number
  action: string
  onAction: () => void
}) {
  const { t } = useLanguage()
  const lit = Math.round(Math.min(1, Math.max(0, progress)) * TICKS)
  const Guide = kind === 'palm' ? Hand : ScanFace
  return (
    <div className={`cap is-${tone}`}>
      <div className="cap-ring">
        <svg className="cap-ticks" viewBox="0 0 100 100" aria-hidden="true">
          {Array.from({ length: TICKS }, (_, i) => {
            const angle = (i / TICKS) * Math.PI * 2 - Math.PI / 2
            const cos = Math.cos(angle), sin = Math.sin(angle)
            return <line key={i} className={i < lit ? 'is-lit' : undefined} style={{ ['--i' as string]: i }}
              x1={50 + cos * 44} y1={50 + sin * 44} x2={50 + cos * 49.5} y2={50 + sin * 49.5} />
          })}
        </svg>
        <div className="cap-view">
          <video ref={video} playsInline muted aria-label={t('Camera preview')} />
          <canvas ref={overlay} aria-hidden="true" />
          {(tone === 'searching' || tone === 'loading') && <Guide className="cap-guide" size={64} strokeWidth={1} aria-hidden="true" />}
        </div>
      </div>

      {steps && steps.length > 1 && (
        <ol className="cap-steps" aria-label={t(kind === 'palm' ? 'Palm positions' : 'Steps')}>
          {steps.map((title, i) => (
            <li key={title} className={i < step ? 'is-done' : i === step ? 'is-now' : undefined} aria-current={i === step ? 'step' : undefined}>
              <span className="cap-step-bar" aria-hidden="true" />
              <span className="cap-step-label">{i < step && <Check size={12} strokeWidth={3} aria-hidden="true" />}{title}</span>
            </li>
          ))}
        </ol>
      )}

      <div className="cap-text">
        <p className="cap-hint" aria-live="polite">{hint}</p>
        {detail && <p className="cap-detail">{detail}</p>}
      </div>
      <button type="button" className="cap-action" onClick={onAction}>{action}</button>
    </div>
  )
}

/** Shown instead of the viewfinder when the camera is blocked or detection cannot load. */
export function CaptureProblem({ message, action, onAction }: { message: string; action: string; onAction: () => void }): ReactNode {
  return (
    <div className="cap cap-problem" role="alert">
      <span className="cap-problem-icon" aria-hidden="true"><VideoOff size={28} strokeWidth={1.5} /></span>
      <p className="cap-hint">{message}</p>
      <button type="button" className="cap-action" onClick={onAction}>{action}</button>
    </div>
  )
}
