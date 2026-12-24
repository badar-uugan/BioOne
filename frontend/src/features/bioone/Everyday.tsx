import { useInView } from 'motion/react'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useLanguage } from '../../app/language'
import AnimatedContent from '../../components/AnimatedContent'
import { LazyOnView } from '../../shared/LazyOnView'
import './everyday.css'

const ParticleRays = lazy(() => import('../../components/ParticleRays'))

const examples = [
  {
    name: 'B1Pay', image: 'pay',
    mn: ['Кофе шопод', 'Кофеныхоо төлбөрийг алга эсвэл нүүрээрээ баталгаажуулна.'],
    en: ['At a café', 'Confirm your coffee payment with your palm or face.'],
  },
  {
    name: 'B1Pass', image: 'pass',
    mn: ['Тоглолтын үүдэнд', 'Тасалбараа утаснаасаа хайлгүй, алгаа харуулаад нэвтэрнэ.'],
    en: ['At a concert', 'Show your palm at the gate to check your ticket without taking out your phone.'],
  },
  {
    name: 'B1Attend', image: 'attend',
    mn: ['Хичээлдээ орохдоо', 'Ангийн үүдэнд камер руу хараад ирцээ бүртгүүлнэ.'],
    en: ['Before class', 'Look at the camera by the classroom door to record your attendance.'],
  },
  {
    name: 'B1Care', image: 'care',
    mn: ['Эмнэлэгт очихдоо', 'Хүлээн авах хэсэгт нүүрээ таниулж, үзлэгтээ ирснээ бүртгүүлнэ.'],
    en: ['At the clinic', 'Check in for your appointment with a face scan at reception.'],
  },
]

function Connections() {
  const svg = useRef<SVGSVGElement>(null)
  const [paths, setPaths] = useState<string[]>([])

  useEffect(() => {
    const grid = svg.current!.nextElementSibling as HTMLElement
    const cards = Array.from(grid.querySelectorAll('article'))
    const observer = new ResizeObserver(() => {
      const center = grid.clientWidth / 2
      const top = cards[0].offsetTop
      setPaths(cards.map(card => {
        const x = card.offsetLeft + card.offsetWidth / 2
        const y = card.offsetTop
        const side = Math.sign(x - center)
        // Route the second pair down the gutter before branching over the lower cards.
        if (y > top) {
          const lane = center + side * 3
          return `M${lane} 0 V${y - 32} C${lane} ${y - 8} ${x} ${y - 32} ${x} ${y}`
        }
        const start = center + side * (Math.abs(x - center) > center / 1.6 ? 27 : 10)
        return `M${start} -6 C${start} ${y * .65} ${x} ${y * .2} ${x} ${y}`
      }))
    })
    observer.observe(grid)
    cards.forEach(card => observer.observe(card))
    return () => observer.disconnect()
  }, [])

  return (
    <svg ref={svg} className="everyday-wires" aria-hidden="true">
      {paths.map((d, index) => (
        <g key={index}>
          <path d={d} />
          <path d={d} pathLength="100" className="everyday-current" style={{ animationDelay: `${index * .22}s` }} />
        </g>
      ))}
    </svg>
  )
}

export function Everyday() {
  const { language } = useLanguage()
  const section = useRef<HTMLElement>(null)
  const visible = useInView(section)
  const mn = language === 'mn'
  return (
    <section ref={section} className="everyday" data-visible={visible} aria-labelledby="everyday-heading">
      <div className="everyday-rays" aria-hidden="true">
        <LazyOnView>
          <Suspense fallback={null}>
            <ParticleRays color="#3b82f6" particleColor="#0061ff" />
          </Suspense>
        </LazyOnView>
      </div>
      <div className="container">
        <AnimatedContent as="header" distance={16} duration={0.6}>
          <p>{mn ? 'Хэрэглээний жишээ' : 'Example scenarios'}</p>
          <h2 id="everyday-heading">{mn ? 'Өдөр тутамд BioOne‑ийг хэрхэн ашиглах вэ?' : 'How could you use BioOne in everyday life?'}</h2>
        </AnimatedContent>
        <div className="everyday-mark" aria-hidden="true">
          BioOne
          {[0, 1, 2, 3].map(index => (
            <span className="everyday-ring" key={index} style={{ animationDelay: `-${index * 1.3}s` }} />
          ))}
        </div>
        <div className="everyday-network">
          <Connections />
          <AnimatedContent className="everyday-grid" distance={24} duration={0.7} stagger={0.08} threshold={0.04}>
            {examples.map(({ name, image, ...copy }) => {
              const [title, description] = copy[language]
              return (
                <article key={name}>
                  <img src={`/art/everyday/${image}.jpg`} alt="" width="864" height="486" loading="lazy" decoding="async" />
                  <h3>{title}</h3>
                  <p>{description}</p>
                </article>
              )
            })}
          </AnimatedContent>
        </div>
      </div>
    </section>
  )
}
