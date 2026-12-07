import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Hand, ImageOff, ScanFace } from 'lucide-react'
import { useInView } from 'motion/react'
import { useLanguage } from '../../../app/language'
import { Reveal } from '../../../shared/Reveal'
import type { VectorAnchors } from '../vectorScene'
import './explainer.css'

const steps = [
  ['The camera looks', 'An ordinary RGB camera sees your palm or face. No special sensor is needed.'],
  ['The picture becomes numbers', 'AI measures the lines of your palm or the shape of your face and turns them into a list of numbers, called a vector.'],
  ['The picture is let go', 'The camera frames are used once and not saved. Only the list of numbers is kept.'],
  ['Next time, numbers are compared', 'A new scan makes new numbers. If they are close enough to the saved ones, it is a match.'],
] as const

const captions = ['Camera is looking', 'Measuring features', 'Numbers kept, picture dropped', 'Comparing numbers', 'Numbers are close: matched'] as const

const palmNumbers = ['0.82', '−0.14', '0.57', '0.31', '−0.66']
const faceNumbers = ['−0.38', '0.91', '0.08', '−0.52', '0.27']

const at = ([x, y]: [number, number]): CSSProperties => ({ left: `${x}%`, top: `${y}%` })

export function VectorExplainer({ background }: { background?: ReactNode }) {
  const { t } = useLanguage()
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const near = useInView(stageRef, { once: true, margin: '300px' })
  const [mode, setMode] = useState<'loading' | 'ready' | 'fallback'>('loading')
  const [stage, setStage] = useState(0)
  const [layout, setLayout] = useState<{ vertical: boolean; anchors: VectorAnchors } | null>(null)

  useEffect(() => {
    if (!near || !canvasRef.current) return undefined
    let dispose: (() => void) | undefined
    let cancelled = false
    void import('../vectorScene').then(({ mountVectorScene }) => {
      if (cancelled || !canvasRef.current) return
      dispose = mountVectorScene(canvasRef.current, {
        onReady: ready => setMode(ready ? 'ready' : 'fallback'),
        onStage: setStage,
        onLayout: setLayout,
      })
    }).catch(() => setMode('fallback'))
    return () => {
      cancelled = true
      dispose?.()
    }
  }, [near])

  const active = Math.min(stage, 3)
  const numbersKept = stage >= 2
  const shown = mode === 'ready' && layout
  const anchors = layout?.anchors

  return (
    <section className="vx" id="how-it-works" tabIndex={-1} aria-labelledby="vx-heading">
      {background && <div className="section-ascii" aria-hidden="true">{background}</div>}
      <div className="container section-foreground">
        <Reveal>
          <div className="vx-head">
            <h2 id="vx-heading">{t('How a palm or face becomes numbers')}</h2>
            <p>{t('BioOne does not keep your photo. It keeps a short list of numbers that describes it.')}</p>
          </div>
        </Reveal>

        <div ref={stageRef} className={`vx-stage glass-card${layout?.vertical ? ' is-tall' : ''}${mode === 'fallback' ? ' is-static' : ''}`}>
          <canvas ref={canvasRef} className="vx-canvas" aria-hidden="true" />
          {shown && anchors && (
            <div className="vx-nodes">
              <span className="vx-pill is-source" style={at(anchors.palm)}><Hand size={16} aria-hidden="true" />{t('Palm')}</span>
              <span className="vx-pill is-source" style={at(anchors.face)}><ScanFace size={16} aria-hidden="true" />{t('Face')}</span>

              <span className={`vx-pill is-gone${stage === 2 ? ' is-on' : ''}`} style={at(anchors.palmGone)}><ImageOff size={15} aria-hidden="true" />{t('Photo not saved')}</span>
              <span className={`vx-pill is-gone${stage === 2 ? ' is-on' : ''}`} style={at(anchors.faceGone)}><ImageOff size={15} aria-hidden="true" />{t('Photo not saved')}</span>

              <span className="vx-hub" style={at(anchors.hub)} aria-hidden="true">BioOne</span>
              <span className="vx-caption" style={at(anchors.hubTag)} role="status" key={stage}>{t(captions[stage] ?? captions[0])}</span>

              {([['palmVector', 'Palm numbers', palmNumbers], ['faceVector', 'Face numbers', faceNumbers]] as const).map(([key, label, values]) => (
                <div key={key} className={`vx-vector${numbersKept ? ' is-on' : ''}${stage === 4 ? ' is-match' : ''}`} style={at(anchors[key])}>
                  <small>{t(label)}</small>
                  <span className="vx-numbers" translate="no">
                    {values.map(value => <b key={value}>{value}</b>)}<i>…</i>
                  </span>
                </div>
              ))}
            </div>
          )}
          {mode === 'loading' && <span className="vx-loading" aria-hidden="true" />}
        </div>

        <ol className="vx-steps">
          {steps.map(([title, text], index) => (
            <li key={title} className={`glass-card${index === active ? ' is-active' : ''}`} aria-current={index === active && mode === 'ready' ? 'step' : undefined}>
              <span className="vx-index" aria-hidden="true">{index + 1}</span>
              <h3>{t(title)}</h3>
              <p>{t(text)}</p>
            </li>
          ))}
        </ol>

        <p className="vx-note">
          {t('The numbers shown are examples. A real list is longer. Numbers are not a free pass: a stored template is still sensitive biometric data, so it must be protected and the person must be able to delete it.')}
        </p>
      </div>
    </section>
  )
}
