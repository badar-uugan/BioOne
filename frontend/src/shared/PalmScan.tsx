import { useLanguage } from '../app/language'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react'
import { Pause, Play } from 'lucide-react'
import { useReducedMotion } from 'motion/react'

type Phase = 'STANDBY' | 'FRAME' | 'ALIGN' | 'EXTRACT' | 'TEMPLATE' | 'COMPLETE'

type PalmScanProps = {
  auto?: boolean
  labels?: boolean
  className?: string
}

function phaseFor(value: number): Phase {
  if (value < 20) return 'FRAME'
  if (value < 42) return 'ALIGN'
  if (value < 64) return 'EXTRACT'
  if (value < 86) return 'TEMPLATE'
  return 'COMPLETE'
}

export function PalmScan({ auto = true, labels = true, className = '' }: PalmScanProps) {
  const { t } = useLanguage()
  const reduced = useReducedMotion()
  const panel = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const frame = useRef(0)
  const [running, setRunning] = useState(auto && !reduced)
  const [phase, setPhase] = useState<Phase>(auto && !reduced ? 'EXTRACT' : 'STANDBY')
  const animating = running && !reduced

  const apply = useCallback((value: number) => {
    panel.current?.style.setProperty('--scan', `${value}%`)
    const next = phaseFor(value)
    setPhase((current) => (current === next ? current : next))
  }, [])

  useEffect(() => {
    if (!running || reduced) return
    const start = performance.now()
    const tick = (now: number) => {
      const cycle = ((now - start) % 6800) / 6800
      const progress = cycle < 0.86 ? cycle / 0.86 : 1
      apply(12 + progress * 76)
      frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame.current)
  }, [running, reduced, apply])

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (running || reduced) return
    const rect = stage.current?.getBoundingClientRect()
    if (!rect) return
    const value = Math.min(92, Math.max(8, ((event.clientY - rect.top) / rect.height) * 100))
    apply(value)
  }

  const toggle = () => {
    if (reduced) {
      apply(88)
      return
    }
    if (running) {
      setRunning(false)
      return
    }
    apply(12)
    setRunning(true)
  }

  return (
    <div
      ref={panel}
      className={`palm-panel ${className}`.trim()}
      style={{ '--scan': '58%' } as CSSProperties}
      onPointerMove={onPointerMove}
      role="group"
      aria-label={t("Synthetic palm scan visualization")}
    >
      <div className="palm-bar">
        <span>{t("B1 / PALM")}</span>
        <span className="palm-status">
          <i aria-hidden="true" /> {t("Synthetic")}
        </span>
      </div>
      <div className="palm-stage" ref={stage}>
        <div className="palm-orbit" aria-hidden="true" />
        <span className="scan-tick scan-tick-left" aria-hidden="true" />
        <span className="scan-tick scan-tick-right" aria-hidden="true" />
        <img
          className="palm-image"
          src="/art/palm.svg"
          width="330"
          height="395"
          alt={t("Synthetic palmprint illustration with fine ridge texture")}
        />
        <div className="scan-band" aria-hidden="true" />
        {labels && (
          <>
            <span className="palm-tag tag-a">
              {t("Ridge field")} <b>0.42 mm</b>
            </span>
            <span className="palm-tag tag-b">
              {t("Principal lines")} <b>03</b>
            </span>
            <span className="palm-tag tag-c">
              {t("Alignment")} <b>98.2%</b>
            </span>
          </>
        )}
        <span className="palm-axis axis-y" aria-hidden="true">
          Y
        </span>
        <span className="palm-axis axis-x" aria-hidden="true">
          X
        </span>
      </div>
      <div className="palm-bar palm-foot">
        <span>{t("Scan 042")}</span>
        <span className="palm-phase">{t(phase)}</span>
        <button
          type="button"
          className="icon-btn"
          onClick={toggle}
          aria-label={t(animating ? 'Pause palm scan animation' : 'Play palm scan animation')}
        >
          {animating ? <Pause size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
        </button>
      </div>
    </div>
  )
}
