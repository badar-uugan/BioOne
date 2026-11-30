import { useLanguage } from '../../../app/language'
import { Link } from 'react-router-dom'
import { Activity, ArrowUpRight, Camera, Check, HeartHandshake, LockKeyhole, Minus, ShieldCheck, Trash2 } from 'lucide-react'
import { PageHero } from '../../../shared/PageHero'
import { CodeBlock } from '../../../shared/CodeBlock'

const apiCode = `// Planned API shape. Not live.
POST   /v1/enroll
POST   /v1/verify
DELETE /v1/templates/:id

// Every request carries:
//   purpose, consent, subject, modality`

export function DevelopersPage() {
  const { t } = useLanguage()
  return (
    <>
      <PageHero
        eyebrow={t("Developers / B1Dev")}
        title={
          <>
            {t("Build on the")} <span className="serif">{t("signal.")}</span>
          </>
        }
        lede={t("B1Dev is the planned interface between your application and the recognition engine. The API is a design preview, not a live service.")}
        actions={
          <>
            <a className="btn btn-primary" href="#api">
              {t("Read the API shape")} <ArrowUpRight size={15} aria-hidden="true" />
            </a>
            <Link className="btn btn-secondary" to="/b1engine">
              {t("Explore B1Engine")}
            </Link>
          </>
        }
      >
        <CodeBlock code={apiCode} filename="api.txt" />
      </PageHero>

      <section className="section" id="api">
        <div className="container">
          <div className="section-head">
            <div>
              <p className="eyebrow">{t("Three calls")}</p>
              <h2>{t("Enroll. Verify. Delete.")}</h2>
            </div>
            <p>
              {t("Each operation is a separate authorization boundary. Enrollment is not verification, and deletion is not an afterthought.")}
            </p>
          </div>
          <div className="info-grid">
            <div className="info-card">
              <span className="num">POST /v1/enroll</span>
              <Camera size={22} strokeWidth={1.3} aria-hidden="true" />
              <h3>{t("Enrollment")}</h3>
              <p>{t("Create a template with recorded consent, purpose and retention. Return quality, never the raw frame.")}</p>
            </div>
            <div className="info-card">
              <span className="num">POST /v1/verify</span>
              <ShieldCheck size={22} strokeWidth={1.3} aria-hidden="true" />
              <h3>{t("Verification")}</h3>
              <p>{t("Check a live frame against an enrolled template and return a bounded decision with quality context.")}</p>
            </div>
            <div className="info-card">
              <span className="num">DELETE /v1/templates/:id</span>
              <Trash2 size={22} strokeWidth={1.3} aria-hidden="true" />
              <h3>{t("Deletion")}</h3>
              <p>{t("Remove the template across primary records and indexes, and confirm the deletion in the audit trail.")}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <p className="eyebrow">{t("Design principles")}</p>
              <h2>{t("What the contract protects.")}</h2>
            </div>
            <p>
              {t("The API is designed around the assumption that biometric templates are sensitive and that a client should never be trusted to declare a successful match.")}
            </p>
          </div>
          <div className="info-grid four">
            <div className="info-card">
              <span className="num">01</span>
              <LockKeyhole size={22} strokeWidth={1.3} aria-hidden="true" />
              <h3>{t("Server-side keys")}</h3>
              <p>{t("Credentials live on the server. Vite client variables are public.")}</p>
            </div>
            <div className="info-card">
              <span className="num">02</span>
              <HeartHandshake size={22} strokeWidth={1.3} aria-hidden="true" />
              <h3>{t("Consent context")}</h3>
              <p>{t("Purpose and consent travel with the request, not in a separate note.")}</p>
            </div>
            <div className="info-card">
              <span className="num">03</span>
              <Activity size={22} strokeWidth={1.3} aria-hidden="true" />
              <h3>{t("Quality signals")}</h3>
              <p>{t("Low-quality captures fail early and explain why.")}</p>
            </div>
            <div className="info-card">
              <span className="num">04</span>
              <Trash2 size={22} strokeWidth={1.3} aria-hidden="true" />
              <h3>{t("Deletion by design")}</h3>
              <p>{t("Retention is explicit, and deletion is verifiable across the lifecycle.")}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="callout">
            <div>
              <p className="eyebrow">{t("Status")}</p>
              <h2>{t("Design preview. Not live.")}</h2>
            </div>
            <div>
              <p>
                {t("There are no API keys, SDK packages or sandbox environments available today. The code on this page shows the intended shape of the contract.")}
              </p>
              <ul>
                <li>
                  <Minus size={14} aria-hidden="true" /> {t("No live API or credentials")}
                </li>
                <li>
                  <Minus size={14} aria-hidden="true" /> {t("No production SDK or sandbox")}
                </li>
                <li>
                  <Check size={14} aria-hidden="true" /> {t("The design principles are documented")}
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
