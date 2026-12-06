import { Hand, ScanFace, X } from 'lucide-react'
import './scanVerify.css'

const TICKS = 72

/**
 * Shown while the server checks a palm or face, and when it could not: the same round viewfinder and tick ring as the
 * live camera, so the screen does not jump. Busy: a bright comet runs round the ring and a scan band sweeps the sample.
 * Missed: the ring turns red once and the sample is dimmed.
 */
export function ScanVerify({ kind, state, shot, label }: { kind: 'palm' | 'face'; state: 'busy' | 'miss'; shot?: string; label: string }) {
  const Guide = kind === 'palm' ? Hand : ScanFace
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
          {shot ? <img className="sv-shot" src={shot} alt="" /> : <Guide className="sv-guide" size={64} strokeWidth={1} aria-hidden="true" />}
          {state === 'busy' && <div className="sv-band" aria-hidden="true" />}
          {state === 'miss' && <span className="sv-miss" aria-hidden="true"><X size={30} strokeWidth={2.2} /></span>}
        </div>
      </div>
      <p className="sv-label">{label}</p>
    </div>
  )
}
