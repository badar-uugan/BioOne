import { useLanguage } from '../../../app/language'
import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { CodeBlock } from '../../../shared/CodeBlock'
import { Reveal } from '../../../shared/Reveal'

const code = `// Server-side only. Design preview, not a live API.
import { BioOne } from "@bioone/sdk";

const bioone = new BioOne({
  apiKey: process.env.BIOONE_KEY,
});

const result = await bioone.verify({
  modality: "palmprint",
  subject: "sub_8f2c",
  frame, // released after processing
  consent: "consent_2026_04",
});

// { decision: "match", score: 0.982, quality: "good" }`

const principles = [
  {
    title: 'Server-side decisions',
    text: 'Matching stays behind your API boundary. The client receives a result, never a template.',
  },
  {
    title: 'Consent as a field',
    text: 'Every request carries purpose and consent context, so the service can refuse an unauthorized check.',
  },
  {
    title: 'Quality before score',
    text: 'Low-quality captures fail early and explain why. A similarity number alone cannot establish identity.',
  },
]

export function DeveloperSection() {
  const { t } = useLanguage()
  return (
    <section className="section">
      <div className="container">
        <div className="dev-grid">
          <Reveal>
            <p className="eyebrow">
              <b>07</b> {t("/ Developers")}
            </p>
            <h2>{t("Build on the signal.")}</h2>
            <p className="lede" style={{ marginTop: '1.2rem' }}>
              {t("B1Dev is the planned interface between your application and the recognition engine. The API is a design preview, not a live service.")}
            </p>
            <div className="dev-principles">
              {principles.map((principle, index) => (
                <div className="dev-principle" key={principle.title}>
                  <span>0{index + 1}</span>
                  <div>
                    <h3>{t(principle.title)}</h3>
                    <p>{t(principle.text)}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="hero-actions">
              <Link className="btn btn-secondary" to="/developers">
                {t("Developer ecosystem")} <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
              <Link className="text-link" to="/b1dev">
                B1Dev <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </Reveal>
          <Reveal delay={0.1}>
            <CodeBlock code={code} filename="server.ts" />
          </Reveal>
        </div>
      </div>
    </section>
  )
}
