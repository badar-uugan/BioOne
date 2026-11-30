import { useLanguage } from '../../../app/language'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Camera, Check, Minus, ScanLine, ShieldCheck } from 'lucide-react'
import { PageHero } from '../../../shared/PageHero'
import { ScanLab } from '../../../shared/ScanLab'

export function DemoPage() {
  const { t } = useLanguage()
  return (
    <>
      <PageHero
        eyebrow={t("Interactive / Demo")}
        title={
          <>
            {t("A scan you can")} <span className="serif">{t("inspect.")}</span>
          </>
        }
        lede={t("Move through the pipeline, pause the scan and read the values. Everything is synthetic. No camera is requested and no identity is verified.")}
        actions={
          <>
            <Link className="btn btn-primary" to="/technology/palm">
              {t("Explore palmprint")} <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
            <Link className="btn btn-secondary" to="/developers">
              {t("Build with BioOne")}
            </Link>
          </>
        }
      />

      <section className="section">
        <div className="container">
          <ScanLab />
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <p className="eyebrow">{t("How to read it")}</p>
              <h2>{t("Three things to notice.")}</h2>
            </div>
            <p>
              {t("The demo is a visual explanation, not a biometric test. It shows the order of the pipeline and the kind of information each stage would produce.")}
            </p>
          </div>
          <div className="info-grid">
            <div className="info-card">
              <span className="num">01</span>
              <Camera size={22} strokeWidth={1.3} aria-hidden="true" />
              <h3>{t("The scan is synthetic")}</h3>
              <p>{t("The palm is an original illustration. The scan line moves over an image, not a camera feed.")}</p>
            </div>
            <div className="info-card">
              <span className="num">02</span>
              <ScanLine size={22} strokeWidth={1.3} aria-hidden="true" />
              <h3>{t("The values are illustrative")}</h3>
              <p>{t("Focus, exposure, embedding dimensions and similarity are generated for the interface.")}</p>
            </div>
            <div className="info-card">
              <span className="num">03</span>
              <ShieldCheck size={22} strokeWidth={1.3} aria-hidden="true" />
              <h3>{t("Nothing is stored")}</h3>
              <p>{t("No camera permission, no biometric samples, no templates and no matching service.")}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="callout">
            <div>
              <p className="eyebrow">{t("Demo boundary")}</p>
              <h2>{t("Simulation, clearly labeled.")}</h2>
            </div>
            <div>
              <p>
                {t("A simulated match is never a production authentication decision. The interface marks the simulation at the point of use, not in a footnote.")}
              </p>
              <ul>
                <li>
                  <Check size={14} aria-hidden="true" /> {t("Every interactive panel is labeled synthetic")}
                </li>
                <li>
                  <Minus size={14} aria-hidden="true" /> {t("No real biometric authentication")}
                </li>
                <li>
                  <Minus size={14} aria-hidden="true" /> {t("No payment or access decision")}
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
