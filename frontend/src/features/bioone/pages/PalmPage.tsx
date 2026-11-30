import { useLanguage } from '../../../app/language'
import { Link } from 'react-router-dom'
import { Activity, ArrowUpRight, Check, Fingerprint, Minus, Move3d, Ruler, ScanLine, Sun } from 'lucide-react'
import { PageHero } from '../../../shared/PageHero'
import { PalmScan } from '../../../shared/PalmScan'
import { ProcessSteps } from '../../../shared/ProcessSteps'

export function PalmPage() {
  const { t } = useLanguage()
  return (
    <>
      <PageHero
        eyebrow={t("Technology / Palmprint")}
        title={
          <>
            {t("Read the")} <span className="serif">{t("surface.")}</span>
          </>
        }
        lede={t("The palm is a dense signal. Principal lines, ridge texture and hand geometry survive changes in lighting and distance better than a single flat feature.")}
        actions={
          <>
            <Link className="btn btn-primary" to="/register">
              {t("Register")} <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
            <Link className="btn btn-secondary" to="/technology">
              {t("Back to technology")}
            </Link>
          </>
        }
      >
        <PalmScan auto={false} />
      </PageHero>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <p className="eyebrow">{t("What the camera sees")}</p>
              <h2>{t("Three kinds of detail.")}</h2>
            </div>
            <p>
              {t("A palmprint is not one feature. It is a hierarchy of structure, from the dominant creases down to the fine ridges between them.")}
            </p>
          </div>
          <div className="info-grid">
            <div className="info-card">
              <span className="num">01</span>
              <Fingerprint size={22} strokeWidth={1.3} aria-hidden="true" />
              <h3>{t("Principal lines")}</h3>
              <p>{t("Three dominant creases give the palm a stable macro structure that survives moderate changes in pose.")}</p>
            </div>
            <div className="info-card">
              <span className="num">02</span>
              <ScanLine size={22} strokeWidth={1.3} aria-hidden="true" />
              <h3>{t("Ridge texture")}</h3>
              <p>{t("Fine ridges add entropy between the lines. Visible light can resolve them at close range with a sharp frame.")}</p>
            </div>
            <div className="info-card">
              <span className="num">03</span>
              <Move3d size={22} strokeWidth={1.3} aria-hidden="true" />
              <h3>{t("Hand geometry")}</h3>
              <p>{t("The open palm adds a coarse shape signal that helps reject frames that are incomplete or badly angled.")}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <p className="eyebrow">{t("Pipeline")}</p>
              <h2>{t("The palm pipeline.")}</h2>
            </div>
            <p>
              {t("The planned engine treats capture quality as part of the result. A confident match on a poor frame is not a useful outcome.")}
            </p>
          </div>
          <ProcessSteps />
          <div className="process-note">
            <span>{t("Planned production sequence.")}</span>
            <span>{t("No live recognition is performed on this site.")}</span>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <p className="eyebrow">{t("Capture conditions")}</p>
              <h2>{t("What must be measured.")}</h2>
            </div>
            <p>
              {t("A feasibility study would record false accepts, false rejects and capture failures across cameras, lighting and skin tones before any threshold is chosen.")}
            </p>
          </div>
          <div className="info-grid four">
            <div className="info-card">
              <span className="num">A</span>
              <Sun size={22} strokeWidth={1.3} aria-hidden="true" />
              <h3>{t("Lighting")}</h3>
              <p>{t("Direct sun, low light and mixed color temperature all change the visible ridge contrast.")}</p>
            </div>
            <div className="info-card">
              <span className="num">B</span>
              <Ruler size={22} strokeWidth={1.3} aria-hidden="true" />
              <h3>{t("Distance")}</h3>
              <p>{t("The palm must fill enough of the frame for the ridge field to survive compression and focus.")}</p>
            </div>
            <div className="info-card">
              <span className="num">C</span>
              <Move3d size={22} strokeWidth={1.3} aria-hidden="true" />
              <h3>{t("Angle")}</h3>
              <p>{t("Roll, pitch and yaw change the projected crease geometry. Alignment has to be robust.")}</p>
            </div>
            <div className="info-card">
              <span className="num">D</span>
              <Activity size={22} strokeWidth={1.3} aria-hidden="true" />
              <h3>{t("Motion")}</h3>
              <p>{t("Hand movement introduces blur. The capture gate must reject it before extraction.")}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="callout">
            <div>
              <p className="eyebrow">{t("Prototype boundary")}</p>
              <h2>{t("Synthetic visuals. No camera. No matching.")}</h2>
            </div>
            <div>
              <p>
                {t("The palm on this page is an original illustration. The scan line is a visual demonstration, not a measurement of a real hand.")}
              </p>
              <ul>
                <li>
                  <Check size={14} aria-hidden="true" /> {t("The pipeline is explained end to end")}
                </li>
                <li>
                  <Minus size={14} aria-hidden="true" /> {t("No camera permission is requested")}
                </li>
                <li>
                  <Minus size={14} aria-hidden="true" /> {t("No template is created or compared")}
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
