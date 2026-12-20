import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowUpRight, GraduationCap, HeartPulse, Pause, Play, TicketCheck, Wallet } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useLanguage } from '../../app/language'
import { ProductName } from '../../shared/ProductName'

const uses = [
  { name: 'B1Pay', path: '/b1pay', Icon: Wallet, mn: 'Төлбөр тооцоо', en: 'Payments', tone: '#76a6ff' },
  { name: 'B1Attend', path: '/b1attend', Icon: GraduationCap, mn: 'Хичээлийн ирц', en: 'Attendance', tone: '#50dbad' },
  { name: 'B1Pass', path: '/b1pass', Icon: TicketCheck, mn: 'Тасалбар', en: 'Tickets', tone: '#ffce58' },
  { name: 'B1Care', path: '/b1care', Icon: HeartPulse, mn: 'Эмнэлгийн бүртгэл', en: 'Clinic check-in', tone: '#ff8592' },
] as const

export function HeroProducts() {
  const { language } = useLanguage()
  return (
    <ul className="intro-uses">
      {uses.map(({ name, path, Icon, tone, ...labels }) => (
        <li key={name} style={{ '--use-tone': tone } as CSSProperties}>
          <Link to={path}>
            <Icon size={24} strokeWidth={1.6} aria-hidden="true" />
            <span><b><ProductName name={name} /></b>{labels[language]}</span>
            <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function HeroBiometrics() {
  const { t, language } = useLanguage()
  const [paused, setPaused] = useState(false)
  const toggle = useRef<((paused: boolean) => void) | null>(null)
  const label = language === 'mn'
    ? (paused ? 'Хөдөлгөөнийг үргэлжлүүлэх' : 'Хөдөлгөөнийг түр зогсоох')
    : (paused ? 'Play animation' : 'Pause animation')
  const canvas = useRef<HTMLCanvasElement>(null)
  const [scene, setScene] = useState<'loading' | 'ready' | 'fallback'>('loading')

  useEffect(() => {
    let active = true
    let dispose: (() => void) | undefined
    void import('./biometricScene').then(({ mountBiometricScene }) => {
      if (active && canvas.current) {
        const controls = mountBiometricScene(canvas.current, (ready) => {
          if (active) setScene(ready ? 'ready' : 'fallback')
        })
        dispose = controls.dispose
        toggle.current = controls.pause
      }
    }).catch(() => {
      if (active) setScene('fallback')
    })
    return () => {
      active = false
      dispose?.()
    }
  }, [])

  return (
    <div className="intro-visual" data-scene={scene}>
      <div className="intro-model" role="img" aria-label={t('3D palm and face visualization')}>
        {scene !== 'ready' && <img className="intro-art" src="/art/biometric-study.jpg" alt="" width={1536} height={1024} />}
        <canvas ref={canvas} aria-hidden="true" />
      </div>
      {scene === 'ready' && (
        <button type="button" className="intro-pause" aria-label={label} title={label} onClick={() => {
          toggle.current?.(!paused)
          setPaused(!paused)
        }}>
          {paused ? <Play size={15} /> : <Pause size={15} />}
        </button>
      )}
    </div>
  )
}
