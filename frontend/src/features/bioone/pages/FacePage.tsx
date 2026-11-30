import { useLanguage } from '../../../app/language'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Check, Fingerprint, LockKeyhole, Minus, ScanLine, ShieldCheck, Sun, UserCheck } from 'lucide-react'
import { PageHero } from '../../../shared/PageHero'
import { FaceVisual } from '../../../shared/FaceVisual'

export function FacePage() {
  const { t } = useLanguage()
  return (
    <>
      <PageHero
        eyebrow={t("Technology / Face / Planned")}
        title={
          <>
            {t("A second modality,")} <span className="serif">{t("on the roadmap.")}</span>
          </>
        }
        lede={t("Face recognition is planned after palmprint validation. It is useful when a palm is occupied, inaccessible or simply slower than a glance.")}
        actions={
          <>
            <Link className="btn btn-primary" to="/technology/palm">
              {t("Explore palmprint")} <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
            <a className="btn btn-secondary" href="#status">
              {t("Read the status")}
            </a>
          </>
        }
      >
        <FaceVisual />
      </PageHero>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <p className="eyebrow">{t("Why face")}</p>
              <h2>{t("A useful fallback, not a shortcut.")}</h2>
            </div>
            <p>
              {t("A second modality only earns its place if it handles moments the palm cannot, without weakening the privacy or quality of the first.")}
            </p>
          </div>
          <div className="info-grid">
            <div className="info-card">
              <span className="num">01</span>
              <ScanLine size={22} strokeWidth={1.3} aria-hidden="true" />
              <h3>{t("Hands-free")}</h3>
              <p>{t("Useful when a hand is carrying something, wearing a glove or unable to reach a reader.")}</p>
            </div>
            <div className="info-card">
              <span className="num">02</span>
              <UserCheck size={22} strokeWidth={1.3} aria-hidden="true" />
              <h3>{t("Fallback")}</h3>
              <p>{t("A second path when a palm capture fails quality checks in the moment.")}</p>
            </div>
            <div className="info-card">
              <span className="num">03</span>
              <Fingerprint size={22} strokeWidth={1.3} aria-hidden="true" />
              <h3>{t("Familiar")}</h3>
              <p>{t("People already understand a camera check. The interface can stay quiet and direct.")}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="section" id="status">
        <div className="container">
          <div className="section-head">
            <div>
              <p className="eyebrow">{t("Evaluation areas")}</p>
              <h2>{t("What must be proven.")}</h2>
            </div>
            <p>
              {t("Face work would need its own evidence. A palmprint result does not transfer to a different modality, camera or threat model.")}
            </p>
          </div>
          <div className="info-grid four">
            <div className="info-card">
              <span className="num">A</span>
              <Sun size={22} strokeWidth={1.3} aria-hidden="true" />
              <h3>{t("Lighting and pose")}</h3>
              <p>{t("Performance across backlight, low light, angle and partial occlusion.")}</p>
            </div>
            <div className="info-card">
              <span className="num">B</span>
              <ShieldCheck size={22} strokeWidth={1.3} aria-hidden="true" />
              <h3>{t("Liveness")}</h3>
              <p>{t("Presentation-attack detection, replay resistance and failure handling.")}</p>
            </div>
            <div className="info-card">
              <span className="num">C</span>
              <UserCheck size={22} strokeWidth={1.3} aria-hidden="true" />
              <h3>{t("Demographic variation")}</h3>
              <p>{t("Measured error rates across groups, not a single aggregate score.")}</p>
            </div>
            <div className="info-card">
              <span className="num">D</span>
              <LockKeyhole size={22} strokeWidth={1.3} aria-hidden="true" />
              <h3>{t("Privacy")}</h3>
              <p>{t("Consent, transient frames, template protection and deletion.")}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="callout">
            <div>
              <p className="eyebrow">{t("Status")}</p>
              <h2>{t("Planned. Not implemented.")}</h2>
            </div>
            <div>
              <p>
                {t("This page is a research preview. There is no face enrollment, matching or verification on this site, and no face data is collected.")}
              </p>
              <ul>
                <li>
                  <Minus size={14} aria-hidden="true" /> {t("No face capture or enrollment")}
                </li>
                <li>
                  <Minus size={14} aria-hidden="true" /> {t("No face matching or liveness evaluation")}
                </li>
                <li>
                  <Check size={14} aria-hidden="true" /> {t("Separate evaluation is required before any pilot")}
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
