import { useEffect, useRef, useState } from 'react'
import { useLanguage } from '../../app/language'

export function HeroBiometrics() {
  const { t } = useLanguage()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let active = true
    let dispose: (() => void) | undefined
    void import('./biometricScene').then(({ mountBiometricScene }) => {
      if (active && canvas.current) {
        dispose = mountBiometricScene(canvas.current, (visible) => {
          if (active) setReady(visible)
        })
      }
    }).catch(() => {
      if (active) setReady(false)
    })
    return () => {
      active = false
      dispose?.()
    }
  }, [])

  return (
    <div className="intro-visual" data-rendered={ready} role="img" aria-label={t('3D palm and face visualization')}>
      <img className="intro-art" src="/art/biometric-study.jpg" alt="" width={1536} height={1024} />
      <canvas ref={canvas} aria-hidden="true" />
    </div>
  )
}
