import { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { useLanguage } from '../../app/language'

export function HeroBiometrics() {
  const { language } = useLanguage()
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
      <div className="intro-model" role="img" aria-label={language === 'mn'
        ? 'Алганы үндсэн хээ, нүүрний 2D дүрсэн дээрх нүд, хамар, амны байрлалыг харуулсан жишээ'
        : 'Illustration of palm creases and the relative positions of the eyes, nose and mouth in a 2D image'}>
        {scene !== 'ready' && <img className="intro-art" src="/art/biometric-study.jpg" alt="" width={1536} height={1024} />}
        <canvas ref={canvas} aria-hidden="true" />
        <div className="intro-captions" aria-hidden="true">
          <span>{language === 'mn' ? 'Алганы хээ' : 'Palmprint'}</span>
          <span>{language === 'mn' ? '2D нүүр танилт' : '2D face recognition'}</span>
        </div>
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
