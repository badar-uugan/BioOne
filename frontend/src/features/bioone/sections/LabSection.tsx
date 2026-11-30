import { useLanguage } from '../../../app/language'
import { Reveal } from '../../../shared/Reveal'
import { ScanLab } from '../../../shared/ScanLab'

export function LabSection() {
  const { t } = useLanguage()
  return (
    <section className="section">
      <div className="container">
        <Reveal>
          <div className="section-head">
            <div>
              <p className="eyebrow">
                <b>05</b> {t("/ Interactive")}
              </p>
              <h2>{t("Look closer.")}</h2>
            </div>
            <p>
              {t("Move through the pipeline and pause the scan. Every value on this panel is generated for illustration. No camera is requested and no biometric data is processed.")}
            </p>
          </div>
        </Reveal>
        <Reveal delay={0.08}>
          <ScanLab />
        </Reveal>
      </div>
    </section>
  )
}
