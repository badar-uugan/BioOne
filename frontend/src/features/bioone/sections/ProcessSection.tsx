import { useLanguage } from '../../../app/language'
import { useEffect, useRef } from 'react'
import { useReducedMotion } from 'motion/react'
import { ProcessSteps } from '../../../shared/ProcessSteps'
import { Reveal } from '../../../shared/Reveal'

export function ProcessSection() {
  const { t } = useLanguage()
  const section = useRef<HTMLElement>(null)
  const line = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()

  useEffect(() => {
    if (reduced) {
      if (line.current) line.current.style.transform = 'scaleX(1)'
      return
    }
    let cancelled = false
    let cleanup: (() => void) | undefined
    void Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(([{ gsap }, { ScrollTrigger }]) => {
      if (cancelled) return
      gsap.registerPlugin(ScrollTrigger)
      const context = gsap.context(() => {
        gsap.fromTo(
          line.current,
          { scaleX: 0 },
          {
            scaleX: 1,
            ease: 'none',
            scrollTrigger: {
              trigger: section.current,
              start: 'top 72%',
              end: 'bottom 78%',
              scrub: true,
            },
          },
        )
      }, section)
      cleanup = () => context.revert()
    })
    return () => {
      cancelled = true
      cleanup?.()
    }
  }, [reduced])

  return (
    <section className="section" ref={section}>
      <div className="container">
        <Reveal>
          <div className="section-head">
            <div>
              <p className="eyebrow">
                <b>04</b> {t("/ How it works")}
              </p>
              <h2>{t("From light to trust.")}</h2>
            </div>
            <p>
              {t("Four stages connect a camera frame to a verification decision. Each stage has its own quality gate, and none of them is allowed to skip the one before it.")}
            </p>
          </div>
        </Reveal>

        <ProcessSteps progressRef={line} />

        <div className="process-note">
          <span>{t("This sequence describes the planned production pipeline.")}</span>
          <span>{t("The website demonstrates the visual concept only.")}</span>
        </div>
      </div>
    </section>
  )
}
