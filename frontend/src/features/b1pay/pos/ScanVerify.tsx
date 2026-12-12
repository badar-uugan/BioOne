import { Hand, ScanFace, X } from 'lucide-react'
import { useReducedMotion } from 'motion/react'
import { SearchTree } from './SearchTree'
import './scanVerify.css'

const TICKS = 72

/**
 * Shown while the server checks a palm or face, and when it could not: the same round viewfinder and tick ring as the
 * live camera, so the screen does not jump. Busy: a bright comet runs round the ring while a soft radar sweep and pulses play over the icon. The captured image is never shown.
 * Missed: the ring turns red once and the sample is dimmed.
 */
export function ScanVerify({ kind, state, label }: { kind: 'palm' | 'face'; state: 'busy' | 'miss'; label: string }) {
  const Guide = kind === 'palm' ? Hand : ScanFace
  const reduce = Boolean(useReducedMotion())
  // Palm is a 1:N search across the customers: shown as a palm hopping through a gallery. Face is a 1:1 check: the ring.
  if (kind === 'palm' && state === 'busy') {
    return (
      <div className="sv is-palm is-busy is-tree" role="status">
        <SearchTree reduce={reduce} />
        <p className="sv-label">{label}</p>
      </div>
    )
  }
  return (
    <div className={`sv is-${kind} is-${state}`} role="status">
      <div className="sv-ring">
        <svg className="sv-ticks" viewBox="0 0 100 100" aria-hidden="true">
          {Array.from({ length: TICKS }, (_, i) => {
            const angle = (i / TICKS) * Math.PI * 2 - Math.PI / 2
            const cos = Math.cos(angle), sin = Math.sin(angle)
            return <line key={i} style={{ ['--i' as string]: i }} x1={50 + cos * 44} y1={50 + sin * 44} x2={50 + cos * 49.5} y2={50 + sin * 49.5} />
          })}
        </svg>
        <div className="sv-view">
          {state === 'busy' && <>
            <span className="sv-radar" aria-hidden="true" />
            <span className="sv-pulse" aria-hidden="true" />
            <span className="sv-pulse is-late" aria-hidden="true" />
          </>}
          <Guide className="sv-guide" size={64} strokeWidth={1.2} aria-hidden="true" />
          {state === 'miss' && <span className="sv-miss" aria-hidden="true"><X size={30} strokeWidth={2.2} /></span>}
        </div>
      </div>
      <p className="sv-label">{label}</p>
    </div>
  )
}
