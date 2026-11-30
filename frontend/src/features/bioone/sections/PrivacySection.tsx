import { useLanguage } from '../../../app/language'
import { Check } from 'lucide-react'
import { Reveal } from '../../../shared/Reveal'

const prototype = [
  'No camera access',
  'Synthetic palm and face visuals only',
  'No biometric samples or templates stored',
  'Payments and matches are explicitly simulated',
]

const production = [
  'Informed consent before capture',
  'Transient frames, released after processing',
  'Encrypted templates with purpose-bound access',
  'Liveness, threshold evaluation and auditable deletion',
]

export function PrivacySection() {
  const { t } = useLanguage()
  return (
    <section className="section" id="privacy" tabIndex={-1}>
      <div className="container">
        <Reveal>
          <div className="privacy-intro">
            <h2 className="privacy-statement">
              {t("Privacy is a")} <em>{t("design constraint")}</em>{t(", not a feature.")}
            </h2>
            <p className="privacy-copy">
              {t("Biometric data is not ordinary data. The prototype is built to show the idea without collecting anything. The production design starts from")} <strong>{t("consent, minimization and deletion")}</strong>{t(", and it treats every template as sensitive.")}
            </p>
          </div>
        </Reveal>

        <div className="privacy-grid">
          <Reveal className="privacy-col" delay={0.05}>
            <span className="privacy-tag">{t("In this prototype")}</span>
            <h3>{t("Nothing is captured.")}</h3>
            <p>{t("The site is a static marketing and technology showcase.")}</p>
            <ul className="privacy-list">
              {prototype.map((item) => (
                <li key={item}>
                  <Check size={15} aria-hidden="true" /> {t(item)}
                </li>
              ))}
            </ul>
          </Reveal>
          <Reveal className="privacy-col" delay={0.12}>
            <span className="privacy-tag next">{t("Production intent")}</span>
            <h3>{t("Consent comes first.")}</h3>
            <p>{t("These are requirements for future work, not claims about today.")}</p>
            <ul className="privacy-list">
              {production.map((item) => (
                <li key={item}>
                  <Check size={15} aria-hidden="true" /> {t(item)}
                </li>
              ))}
            </ul>
          </Reveal>
        </div>

        <div className="process-note">
          <span>{t("Prototype capabilities are separated from production intent on every product page.")}</span>
          <span>{t("Read the planned pipeline on the technology page.")}</span>
        </div>
      </div>
    </section>
  )
}
