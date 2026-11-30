import { useLanguage } from '../../../app/language'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Check, Minus } from 'lucide-react'
import { PageHero } from '../../../shared/PageHero'
import { TechMonitor } from '../../../shared/TechMonitor'
import { ProcessSteps } from '../../../shared/ProcessSteps'

export function TechnologyPage() {
  const { t } = useLanguage()
  return (
    <>
      <PageHero
        eyebrow={t("Technology / Overview")}
        title={
          <>
            {t("Identity in")} <span className="serif">{t("visible light.")}</span>
          </>
        }
        lede={t("BioOne starts with the palm. It is contactless, familiar and rich in surface detail. A standard RGB camera is the only sensor required.")}
        actions={
          <>
            <Link className="btn btn-primary" to="/technology/palm">
              {t("Explore palmprint")} <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
            <Link className="btn btn-secondary" to="/technology/face">
              {t("See the face preview")}
            </Link>
          </>
        }
      >
        <TechMonitor active={2} />
      </PageHero>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <p className="eyebrow">{t("Modalities")}</p>
              <h2>{t("Two modalities. One engine.")}</h2>
            </div>
            <p>
              {t("The palm is the core signal. Face is a planned second modality for moments when a palm is occupied, inaccessible or simply slower than a glance.")}
            </p>
          </div>
          <div className="modality-grid">
            <Link className="modality-card" to="/technology/palm">
              <span className="status">{t("Core modality")}</span>
              <div>
                <h3>{t("Palmprint")}</h3>
                <p>{t("Principal lines and ridge texture from a visible-light frame, encoded as a compact template.")}</p>
              </div>
              <ArrowUpRight className="arrow" size={18} aria-hidden="true" />
            </Link>
            <Link className="modality-card" to="/technology/face">
              <span className="status planned">{t("Planned modality")}</span>
              <div>
                <h3>{t("2D face")}</h3>
                <p>{t("A second signal for hands-free moments, evaluated separately after palmprint validation.")}</p>
              </div>
              <ArrowUpRight className="arrow" size={18} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <p className="eyebrow">{t("Pipeline")}</p>
              <h2>{t("Four stages, one signal.")}</h2>
            </div>
            <p>
              {t("Capture, extract, match and verify. Each stage has a quality gate, and the decision stays behind the API boundary.")}
            </p>
          </div>
          <ProcessSteps />
          <div className="process-note">
            <span>{t("The sequence is a planned production pipeline.")}</span>
            <span>{t("This site runs no recognition model.")}</span>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="callout">
            <div>
              <p className="eyebrow">{t("Prototype boundary")}</p>
              <h2>{t("What this site does.")}</h2>
            </div>
            <div>
              <p>
                {t("The technology pages explain the design. They do not capture, enroll or verify anyone. The visuals are synthetic and the values are illustrative.")}
              </p>
              <ul>
                <li>
                  <Check size={14} aria-hidden="true" /> {t("Synthetic palm and face diagrams")}
                </li>
                <li>
                  <Check size={14} aria-hidden="true" /> {t("Clear separation of core and planned work")}
                </li>
                <li>
                  <Minus size={14} aria-hidden="true" /> {t("No camera access or biometric samples")}
                </li>
                <li>
                  <Minus size={14} aria-hidden="true" /> {t("No live matching, enrollment or verification")}
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
