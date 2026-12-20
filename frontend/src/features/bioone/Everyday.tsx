import { ArrowUpRight } from 'lucide-react'
import { useInView } from 'motion/react'
import { lazy, Suspense, useRef } from 'react'
import { Link } from 'react-router-dom'
import { useLanguage } from '../../app/language'
import AnimatedContent from '../../components/AnimatedContent'
import { LazyOnView } from '../../shared/LazyOnView'
import { ProductName } from '../../shared/ProductName'
import './everyday.css'

const ParticleRays = lazy(() => import('../../components/ParticleRays'))

const examples = [
  {
    name: 'B1Pay', image: 'pay',
    mn: ['Кофе шопод', 'Кофеныхоо төлбөрийг алга, нүүрээрээ баталгаажуулна.'],
    en: ['At a café', 'Confirm your coffee payment with your palm and face.'],
  },
  {
    name: 'B1Attend', image: 'attend',
    mn: ['Хичээлдээ орохдоо', 'Ангийн үүдэнд камер руу хараад ирцээ бүртгүүлнэ.'],
    en: ['Before class', 'Look at the camera by the classroom door to record your attendance.'],
  },
  {
    name: 'B1Pass', image: 'pass',
    mn: ['Тоглолтын үүдэнд', 'Тасалбараа утаснаасаа хайлгүй, алгаа харуулаад нэвтэрнэ.'],
    en: ['At a concert', 'Show your palm at the gate to check your ticket without taking out your phone.'],
  },
  {
    name: 'B1Care', image: 'care',
    mn: ['Эмнэлэгт очихдоо', 'Хүлээн авах хэсэгт нүүрээ таниулж, үзлэгтээ ирснээ бүртгүүлнэ.'],
    en: ['At the clinic', 'Check in for your appointment with a face scan at reception.'],
  },
]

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
        <AnimatedContent className="everyday-grid" distance={24} duration={0.7} stagger={0.08} threshold={0.04}>
          {examples.map(({ name, image, ...copy }) => {
            const [title, description] = copy[language]
            return (
              <Link key={name} to={`/${name.toLowerCase()}`}>
                <img src={`/art/everyday/${image}.jpg`} alt="" width="864" height="486" loading="lazy" decoding="async" />
                <h3>{title}</h3>
                <p>{description}</p>
                <span className="everyday-link"><ProductName name={name} /><ArrowUpRight size={17} aria-hidden="true" /></span>
              </Link>
            )
          })}
        </AnimatedContent>
      </div>
    </section>
  )
}
