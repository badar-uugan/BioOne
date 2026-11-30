import { useLanguage } from '../../../app/language'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Camera, Check, HeartHandshake, Minus, ShieldCheck } from 'lucide-react'
import { PageHero } from '../../../shared/PageHero'
import { PalmScan } from '../../../shared/PalmScan'

export function AboutPage() {
  const { t } = useLanguage()
  return (
    <>
      <PageHero
        eyebrow={t("About / BioOne")}
        title={
          <>
            {t("A quieter interface to")} <span className="serif">{t("identity.")}</span>
          </>
        }
        lede={t("BioOne is a concept platform exploring contactless biometrics through the camera already in your device. The first focus is the palm.")}
        actions={
          <>
            <Link className="btn btn-primary" to="/technology">
              {t("Explore the technology")} <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
            <Link className="btn btn-secondary" to="/technology/palm">
              {t("Read the prototype boundary")}
            </Link>
          </>
        }
      >
        <PalmScan auto={false} labels={false} />
      </PageHero>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <p className="eyebrow">{t("What we believe")}</p>
              <h2>{t("Four constraints.")}</h2>
            </div>
            <p>
              {t("The interesting part of biometrics is not the model. It is the set of limits that keep the model honest.")}
            </p>
          </div>
          <div className="info-grid four">
            <div className="info-card">
              <span className="num">01</span>
              <Camera size={22} strokeWidth={1.3} aria-hidden="true" />
              <h3>{t("Visible light")}</h3>
              <p>{t("No infrared, no depth sensor, no dedicated hardware. The camera is the sensor.")}</p>
            </div>
            <div className="info-card">
              <span className="num">02</span>
              <HeartHandshake size={22} strokeWidth={1.3} aria-hidden="true" />
              <h3>{t("Consent first")}</h3>
              <p>{t("Enrollment and verification are separate, visible acts with a stated purpose.")}</p>
            </div>
            <div className="info-card">
              <span className="num">03</span>
              <ShieldCheck size={22} strokeWidth={1.3} aria-hidden="true" />
              <h3>{t("Evidence over magic")}</h3>
              <p>{t("A score is not a decision. Quality, liveness and thresholds all matter.")}</p>
            </div>
            <div className="info-card">
              <span className="num">04</span>
              <Check size={22} strokeWidth={1.3} aria-hidden="true" />
              <h3>{t("Label the simulation")}</h3>
              <p>{t("A concept should never pretend to be a product. The boundary stays visible.")}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <p className="eyebrow">{t("Where we are")}</p>
              <h2>{t("An honest timeline.")}</h2>
            </div>
            <p>
              {t("The foundation is a marketing and technology showcase. Recognition performance and pilot readiness remain open.")}
            </p>
          </div>
          <div className="timeline">
            <div className="timeline-item">
              <span>{t("Now")}</span>
              <p>{t("Concept prototype. A static showcase with synthetic visuals and product concepts.")}</p>
            </div>
            <div className="timeline-item">
              <span>{t("Next")}</span>
              <p>{t("Palm evaluation. Capture quality, embeddings, matching and liveness on consented evaluation data.")}</p>
            </div>
            <div className="timeline-item">
              <span>{t("Later")}</span>
              <p>{t("Face evaluation. A separate study with its own quality, liveness and demographic evidence.")}</p>
            </div>
            <div className="timeline-item">
              <span>{t("Production")}</span>
              <p>{t("Not yet. No production recognition, payments or clinical integrations are available.")}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="callout">
            <div>
              <p className="eyebrow">{t("The name")}</p>
              <h2>{t("Biology as the signal.")}</h2>
            </div>
            <div>
              <p>
                {t("BioOne is a working name for a platform that treats biology as the signal and identity as the service. One engine, six product surfaces, and a boundary that stays visible.")}
              </p>
              <ul>
                <li>
                  <Check size={14} aria-hidden="true" /> {t("Built on a standard RGB camera")}
                </li>
                <li>
                  <Check size={14} aria-hidden="true" /> {t("Designed for consent and deletion")}
                </li>
                <li>
                  <Minus size={14} aria-hidden="true" /> {t("Not a production identity provider")}
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
