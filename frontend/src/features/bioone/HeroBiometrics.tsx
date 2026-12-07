import { useEffect, useRef, useState } from 'react'
import { GraduationCap, Wallet } from 'lucide-react'
import { useLanguage } from '../../app/language'
import { ProductName } from '../../shared/ProductName'

export function HeroBiometrics() {
  const { t } = useLanguage()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [scene, setScene] = useState<'loading' | 'ready' | 'fallback'>('loading')

  useEffect(() => {
    let active = true
    let dispose: (() => void) | undefined
    void import('./biometricScene').then(({ mountBiometricScene }) => {
      if (active && canvas.current) {
        dispose = mountBiometricScene(canvas.current, (ready) => {
          if (active) setScene(ready ? 'ready' : 'fallback')
        })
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
    <div className="intro-visual" data-scene={scene} role="img" aria-label={t('3D palm and face visualization')}>
      {scene === 'fallback' && <img className="intro-art" src="/art/biometric-study.jpg" alt="" width={1536} height={1024} />}
      <canvas ref={canvas} aria-hidden="true" />
      <ul className="intro-uses">
        <li className="is-pay">
          <Wallet size={18} aria-hidden="true" />
          <span><b><ProductName name="B1Pay" /></b>{t('Show your palm to pay')}</span>
        </li>
        <li className="is-attend">
          <GraduationCap size={18} aria-hidden="true" />
          <span><b><ProductName name="B1Attend" /></b>{t('Check in to class at the door')}</span>
        </li>
      </ul>
    </div>
  )
}
