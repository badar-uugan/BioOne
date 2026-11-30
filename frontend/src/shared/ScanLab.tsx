import { useLanguage } from '../app/language'
import { useEffect, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { Play, ScanLine } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { PalmScan } from './PalmScan'

type Mode = 'capture' | 'features' | 'match'

const modes: { id: Mode; label: string; title: string; text: string }[] = [
  {
    id: 'capture',
    label: 'Capture',
    title: 'Frame quality',
    text: 'A visible-light frame is checked for focus, exposure and palm coverage before the pipeline continues.',
  },
  {
    id: 'features',
    label: 'Features',
    title: 'Palmprint template',
    text: 'Principal lines and ridge texture are encoded into a fixed-length vector. Raw frames are designed to be released after processing.',
  },
  {
    id: 'match',
    label: 'Match',
    title: 'Template comparison',
    text: 'A similarity score is one input to a verification decision. Liveness and capture quality must clear their own thresholds.',
  },
]

const embedding = Array.from({ length: 48 }, (_, index) => 0.16 + Math.abs(Math.sin(index * 1.73 + 0.42)) * 0.84)

export function ScanLab() {
  const { t } = useLanguage()
  const [mode, setMode] = useState<Mode>('capture')
  const [running, setRunning] = useState(false)
  const [complete, setComplete] = useState(false)
  const reduced = useReducedMotion()

  useEffect(() => {
    if (!running) return
    const order: Mode[] = ['capture', 'features', 'match']
    let index = 0
    const timer = window.setInterval(() => {
      index += 1
      if (index < order.length) {
        setMode(order[index])
      } else {
        setComplete(true)
        setRunning(false)
      }
    }, 1500)
    return () => window.clearInterval(timer)
  }, [running])

  const runPipeline = () => {
    setComplete(false)
    setMode('capture')
    if (reduced) {
      setMode('match')
      setComplete(true)
      return
    }
    setRunning(true)
  }

  const onTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    event.preventDefault()
    const current = modes.findIndex((item) => item.id === mode)
    const next = (current + (event.key === 'ArrowRight' ? 1 : -1) + modes.length) % modes.length
    setMode(modes[next].id)
    document.getElementById(`lab-tab-${modes[next].id}`)?.focus()
  }

  const active = modes.find((item) => item.id === mode) ?? modes[0]

  return (
    <div className="lab">
      <div className="lab-top">
        <span>{t("B1 Engine / interactive schematic")}</span>
        <span className="lab-badge">
          <ScanLine size={12} aria-hidden="true" /> {t("Synthetic demo")}
        </span>
      </div>
      <div className="lab-grid">
        <div className="lab-visual">
          <PalmScan auto />
        </div>
        <div className="lab-panel">
          <div className="lab-tabs" role="tablist" aria-label={t("Pipeline stages")} onKeyDown={onTabKeyDown}>
            {modes.map((item) => (
              <button
                key={item.id}
                id={`lab-tab-${item.id}`}
                type="button"
                role="tab"
                aria-selected={mode === item.id}
                aria-controls="lab-panel"
                tabIndex={mode === item.id ? 0 : -1}
                className="lab-tab"
                onClick={() => setMode(item.id)}
              >
                {t(item.label)}
              </button>
            ))}
          </div>

          <div id="lab-panel" role="tabpanel" aria-labelledby={`lab-tab-${mode}`} className="lab-content">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={mode}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22 }}
              >
                <h3>{t(active.title)}</h3>
                <p>{t(active.text)}</p>

                {mode === 'capture' && (
                  <>
                    <div className="lab-metrics">
                      <div className="lab-metric">
                        <span>{t("Focus")}</span>
                        <strong>
                          94<em>/100</em>
                        </strong>
                      </div>
                      <div className="lab-metric">
                        <span>{t("Exposure")}</span>
                        <strong>
                          87<em>/100</em>
                        </strong>
                      </div>
                      <div className="lab-metric">
                        <span>{t("Coverage")}</span>
                        <strong>
                          91<em>/100</em>
                        </strong>
                      </div>
                    </div>
                    <p className="mono" style={{ marginTop: '0.9rem', color: 'var(--faint)', fontSize: '0.62rem' }}>
                      {t("Illustrative values. No frame is captured.")}
                    </p>
                  </>
                )}

                {mode === 'features' && (
                  <>
                    <div className="embedding" aria-hidden="true">
                      {embedding.map((value, index) => (
                        <i key={index} style={{ height: `${value * 100}%` }} />
                      ))}
                    </div>
                    <div className="lab-metrics">
                      <div className="lab-metric">
                        <span>{t("Dimensions")}</span>
                        <strong>512</strong>
                      </div>
                      <div className="lab-metric">
                        <span>{t("Normalized")}</span>
                        <strong>L2</strong>
                      </div>
                      <div className="lab-metric">
                        <span>{t("Source")}</span>
                        <strong>{t("Synth")}</strong>
                      </div>
                    </div>
                  </>
                )}

                {mode === 'match' && (
                  <>
                    <div className="lab-match">
                      <div className="template">
                        <span>{t("Template A")}</span>
                        <b>{t("enrolled / sub_8f2c")}</b>
                      </div>
                      <div className="template">
                        <span>{t("Template B")}</span>
                        <b>{t("live frame / synth")}</b>
                      </div>
                    </div>
                    <div className="score">
                      <strong>0.982</strong>
                      <span>{t("Similarity / illustrative")}</span>
                    </div>
                    <div className="score-bar">
                      <i />
                    </div>
                    <p className="mono" style={{ marginTop: '0.9rem', color: 'var(--faint)', fontSize: '0.62rem' }}>
                      {t("A score is not an identity decision. No matching runs here.")}
                    </p>
                  </>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
      <div className="lab-foot">
        <p>{t("No camera is requested. No biometric data is processed or stored.")}</p>
        <span className="lab-status" aria-live="polite">
          {t(running ? 'Running' : complete ? 'Simulation complete' : 'Ready')}
        </span>
        <button type="button" className="lab-run" onClick={runPipeline} disabled={running}>
          <Play size={12} aria-hidden="true" /> {t(running ? 'Running pipeline' : 'Run pipeline')}
        </button>
      </div>
    </div>
  )
}
