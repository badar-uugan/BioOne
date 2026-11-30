import { useLanguage } from '../../../app/language'
import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUpRight } from 'lucide-react'
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react'
import { PalmScan } from '../../../shared/PalmScan'

export function Hero() {
  const { t } = useLanguage()
  const hero = useRef<HTMLElement>(null)
  const reduced = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: hero, offset: ['start start', 'end start'] })
  const y = useTransform(scrollYProgress, [0, 1], ['0%', '10%'])
  const opacity = useTransform(scrollYProgress, [0, 0.9], [1, 0.35])

  const rise = (delay: number) =>
    reduced
      ? {}
      : {
          initial: { opacity: 0, y: 18 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.8, delay, ease: [0.16, 1, 0.3, 1] as const },
        }

  return (
    <section className="hero" ref={hero}>
      <div className="container hero-grid">
        <div className="hero-copy">
          <motion.p className="eyebrow" {...rise(0)}>
            {t("Contactless biometrics / RGB palmprint")}
          </motion.p>
          <h1>
            <motion.span className="line" {...rise(0.06)}>
              {t("One identity.")}
            </motion.span>
            <motion.span className="line" {...rise(0.14)}>
              <em>{t("Endless")}</em> {t("possibilities.")}
            </motion.span>
          </h1>
          <motion.p className="hero-lede" {...rise(0.22)}>
            {t("A palm carries a quiet identifier: principal lines, ridge texture, the way light falls across the skin. BioOne turns those signals into a template designed to stay private, using the camera already in your device.")}
          </motion.p>
          <motion.div className="hero-actions" {...rise(0.3)}>
            <Link className="btn btn-primary" to="/#solutions">
              {t("Explore solutions")} <ArrowDown size={15} aria-hidden="true" />
            </Link>
            <Link className="btn btn-secondary" to="/demo">
              {t("Try biometric demo")} <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </motion.div>
          <motion.dl className="hero-meta" {...rise(0.38)}>
            <div>
              <dt>{t("Sensor")}</dt>
              <dd>{t("Standard RGB")}</dd>
            </div>
            <div>
              <dt>{t("Contact")}</dt>
              <dd>{t("None")}</dd>
            </div>
            <div>
              <dt>{t("Core modality")}</dt>
              <dd>{t("2D palmprint")}</dd>
            </div>
          </motion.dl>
          <p className="hero-note">{t("Synthetic visualization. No camera access. No biometric data collected.")}</p>
        </div>
        <motion.div className="hero-visual" style={reduced ? undefined : { y, opacity }}>
          <PalmScan auto />
        </motion.div>
      </div>
      <div className="hero-scroll" aria-hidden="true">
        <span>{t("Scroll")}</span>
        <i />
      </div>
    </section>
  )
}
