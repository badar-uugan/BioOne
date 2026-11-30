import { useLanguage } from '../app/language'
import { AnimatePresence, motion } from 'motion/react'
import { FaceVisual } from './FaceVisual'

const labels = ['RGB capture', 'Palm detection', 'Feature extraction', 'Verification', 'Face preview']

const palmLandmarks = [
  [50, 20],
  [42, 28],
  [58, 28],
  [38, 38],
  [50, 42],
  [62, 38],
  [36, 50],
  [50, 54],
  [64, 50],
  [40, 62],
  [60, 62],
  [50, 72],
  [44, 80],
  [56, 80],
]

function Layer({ active }: { active: number }) {
  const { t } = useLanguage()
  if (active === 0) {
    return (
      <>
        <span className="frame-corner tl" />
        <span className="frame-corner tr" />
        <span className="frame-corner bl" />
        <span className="frame-corner br" />
        <div className="monitor-metrics">
          <span className="metric">
            {t("Focus")} <i><b style={{ width: '94%' }} /></i>
          </span>
          <span className="metric">
            {t("Exposure")} <i><b style={{ width: '87%' }} /></i>
          </span>
          <span className="metric">
            {t("Coverage")} <i><b style={{ width: '91%' }} /></i>
          </span>
        </div>
      </>
    )
  }

  if (active === 1) {
    return (
      <>
        <div className="monitor-box" style={{ top: '14%', left: '26%', width: '48%', height: '72%' }} />
        {palmLandmarks.map(([left, top]) => (
          <span key={`${left}-${top}`} className="landmark" style={{ left: `${left}%`, top: `${top}%` }} />
        ))}
        <span className="monitor-label">{t("Palm detected")}</span>
      </>
    )
  }

  if (active === 2) {
    return (
      <>
        <div className="feature-grid" aria-hidden="true">
          {Array.from({ length: 48 }, (_, index) => (
            <span key={index} className={`feature-cell${index % 3 === 0 || index % 7 === 0 ? ' on' : ''}`} />
          ))}
        </div>
        <span className="monitor-label">{t("512-D embedding")}</span>
      </>
    )
  }

  if (active === 3) {
    return (
      <>
        <div className="monitor-card a">
          <span>{t("Template A")}</span>
          <b>{t("enrolled")}</b>
        </div>
        <div className="monitor-card b">
          <span>{t("Template B")}</span>
          <b>{t("live frame")}</b>
        </div>
        <span className="monitor-score">0.982</span>
      </>
    )
  }

  return <span className="monitor-label">{t("Planned modality")}</span>
}

export function TechMonitor({ active = 0 }: { active?: number }) {
  const { t } = useLanguage()
  const index = Math.min(4, Math.max(0, active))
  return (
    <div className="tech-monitor">
      <div className="monitor-bar">
        <span>{t("B1 Engine / pipeline")}</span>
        <span className="monitor-status">
          <i aria-hidden="true" /> {t("Schematic")}
        </span>
      </div>
      <div className="monitor-stage">
        {index === 4 ? (
          <FaceVisual className="monitor-face" />
        ) : (
          <img className="monitor-palm" src="/art/palm.svg" width="330" height="395" alt="" />
        )}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={index}
            className="monitor-layer"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.28 }}
          >
            <Layer active={index} />
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="monitor-foot">
        <span>{t("Stage 0")}{index + 1}</span>
        <span>{t(labels[index])}</span>
        <span>{t("No camera")}</span>
      </div>
    </div>
  )
}
