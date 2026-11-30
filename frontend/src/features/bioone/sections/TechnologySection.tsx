import { useLanguage } from '../../../app/language'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { Reveal } from '../../../shared/Reveal'
import { TechMonitor } from '../../../shared/TechMonitor'

const stages = [
  {
    title: 'RGB camera capture',
    text: 'A visible-light frame arrives from a standard camera. No infrared, no depth sensor, no contact platen.',
    status: 'Core',
  },
  {
    title: 'Palm detection',
    text: 'The engine locates the hand, estimates orientation and checks that the palm is open, sharp and fully in frame.',
    status: 'Core',
  },
  {
    title: 'Palmprint feature extraction',
    text: 'Principal lines and ridge texture are aligned and encoded as a compact template. Raw frames are designed to be released after processing.',
    status: 'Core',
  },
  {
    title: 'Biometric verification',
    text: 'A new template is compared with an enrolled reference. The decision combines similarity, capture quality and liveness evidence.',
    status: 'Core',
  },
  {
    title: '2D face recognition',
    text: 'A second modality for moments when a palm is not practical. Face work follows palmprint validation and separate evaluation.',
    status: 'Planned',
  },
]

export function TechnologySection() {
  const { t } = useLanguage()
  const [active, setActive] = useState(0)

  return (
    <section className="section" id="technology">
      <div className="container">
        <Reveal>
          <div className="section-head">
            <div>
              <p className="eyebrow">
                <b>02</b> {t("/ Technology")}
              </p>
              <h2>{t("The surface is the signal.")}</h2>
            </div>
            <p>
              {t("A palm carries two useful kinds of information: the geometry of its principal lines and the fine texture between them. BioOne's pipeline is designed to find both in an ordinary RGB frame.")}
            </p>
          </div>
        </Reveal>

        <div className="tech-grid">
          <div className="tech-rows">
            {stages.map((stage, index) => (
              <button
                key={stage.title}
                type="button"
                className={`tech-row${active === index ? ' is-active' : ''}`}
                aria-pressed={active === index}
                onMouseEnter={() => setActive(index)}
                onFocus={() => setActive(index)}
                onClick={() => setActive(index)}
              >
                <span className="tech-index">0{index + 1}</span>
                <span className="tech-copy">
                  <span className="tech-title">{t(stage.title)}</span>
                  <span className="tech-text">{t(stage.text)}</span>
                </span>
                <span className={`tech-status${stage.status === 'Planned' ? ' planned' : ''}`}>{t(stage.status)}</span>
                <ArrowUpRight className="tech-arrow" size={16} aria-hidden="true" />
              </button>
            ))}
          </div>

          <div className="tech-visual">
            <TechMonitor active={active} />
            <div className="tech-foot">
              <span>{t("Illustrative pipeline. No recognition runs here.")}</span>
              <Link className="text-link" to="/technology">
                {t("Read the technology")} <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
