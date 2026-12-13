import { Eye, Hand, ScanFace } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { useInView } from 'motion/react'
import { useLanguage } from '../../app/language'
import AnimatedContent from '../../components/AnimatedContent'

const topics = [
  ['palm', Hand, 'Palm vein', 'Research into vein patterns beneath the palm.'],
  ['face', ScanFace, '3D face', 'Research into facial depth and shape.'],
  ['iris', Eye, 'Iris recognition', 'Research into the texture of the iris.'],
] as const

export function ResearchCards({ background }: { background: ReactNode }) {
  const { t } = useLanguage()
  const gridRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const nearViewport = useInView(gridRef, { once: true, margin: '0px 0px 280px 0px' })

  useEffect(() => {
    if (!nearViewport) return
    let active = true
    let dispose: (() => void) | undefined
    void import('./researchScene').then(({ mountResearchScene }) => {
      if (active && canvasRef.current) dispose = mountResearchScene(canvasRef.current)
    }).catch(() => {
      // Each card keeps its static icon when the 3D scene is unavailable.
    })
    return () => {
      active = false
      dispose?.()
    }
  }, [nearViewport])

  return (
    <section className="research-section" id="next-technology" tabIndex={-1} aria-labelledby="research-heading">
      <div className="section-ascii" aria-hidden="true">
        {background}
      </div>
      <div className="container section-foreground">
        <AnimatedContent as="header" className="research-heading" distance={18} stagger={0.07} duration={0.55}>
          <h2 id="research-heading">{t('Next-generation technologies')}</h2>
          <p>{t('Planned research')}</p>
        </AnimatedContent>
        <AnimatedContent distance={22} threshold={0.08} duration={0.65}>
          <div ref={gridRef} className="research-topics">
            {topics.map(([model, Icon, label, description]) => (
              <article key={model} className="glass-card research-card">
                <div className="research-visual" data-research-model={model} aria-hidden="true">
                  <Icon className="research-fallback" />
                </div>
                <div className="research-copy">
                  <h3>{t(label)}</h3>
                  <p>{t(description)}</p>
                </div>
              </article>
            ))}
            <canvas ref={canvasRef} className="research-canvas" aria-hidden="true" />
          </div>
        </AnimatedContent>
      </div>
    </section>
  )
}
