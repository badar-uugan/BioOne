import { useEffect, useRef, useState } from 'react'
import type { HandLandmarker } from '@mediapipe/tasks-vision'
import { useLanguage } from '../../app/language'
import { cropRoi, palmGeometry, roiQuality, toBase64, ROI_SIZE } from './palmRoi'

type Hint = 'loading' | 'no_hand' | 'too_far' | 'tilted' | 'move' | 'poor' | 'hold' | 'vary' | 'closer' | 'farther'
type Status = 'loading' | 'denied' | 'unavailable' | 'running'

const FRAME_GAP_MS = 350
const PAUSE_MS = 1500 // shows the completed step before the next one starts
const CLOSER = 1.15 // step 2: palm width must be at least this much larger than in step 1
const FARTHER = 0.87 // step 3: palm width must be at most this much of step 1
const STEADY_PX = 0.03 // allowed palm-centre movement between samples, as a fraction of frame width

// Opens the camera, finds one hand with MediaPipe and collects `needed` steady palm ROIs.
// Frames never leave the browser: only the 96x96 grayscale crops are passed on.
export function PalmCapture({ needed, stages = 1, onDone, onCancel, onSignal }: { needed: number; stages?: number; onDone: (samples: string[]) => void; onCancel: () => void; onSignal?: (signal: 'too_far' | 'denied' | 'ready') => void }) {
  const { t } = useLanguage()
  const video = useRef<HTMLVideoElement>(null)
  const overlay = useRef<HTMLCanvasElement>(null)
  const preview = useRef<HTMLCanvasElement>(null)
  const [status, setStatus] = useState<Status>('loading')
  const hintRef = useRef(onSignal)
  useEffect(() => { hintRef.current = onSignal })
  useEffect(() => { if (status === 'denied') hintRef.current?.('denied'); if (status === 'running') hintRef.current?.('ready') }, [status])
  const [hint, setHint] = useState<Hint>('loading')
  useEffect(() => { if (hint === 'too_far') hintRef.current?.('too_far') }, [hint])
  const [count, setCount] = useState(0)
  const [stage, setStage] = useState(0)
  const done = useRef(onDone)
  useEffect(() => { done.current = onDone }, [onDone])

  useEffect(() => {
    let stopped = false
    let stream: MediaStream | undefined
    let landmarker: HandLandmarker | undefined
    let frame = 0
    const scratch = document.createElement('canvas')
    const samples: string[] = []
    let last = { x: 0, y: 0, at: 0 }
    let stageStart = 0 // samples before this index belong to finished stages
    let pauseUntil = 0
    const perStage = Math.ceil(needed / stages)
    const widths: number[] = [] // palm width (fraction of frame) of each collected sample
    let baseWidth = 0

    let closed = false
    const finish = () => {
      stopped = true
      if (closed) return
      closed = true
      cancelAnimationFrame(frame)
      stream?.getTracks().forEach(track => track.stop()) // the camera stops as soon as capture ends
      landmarker?.close()
    }

    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      } catch {
        if (!stopped) setStatus('denied')
        return
      }
      if (stopped) return finish()
      const element = video.current!
      element.srcObject = stream
      await element.play().catch(() => undefined)
      try {
        const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision')
        const fileset = await FilesetResolver.forVisionTasks('/mediapipe/wasm')
        const options = (delegate: 'GPU' | 'CPU') => ({ baseOptions: { modelAssetPath: '/mediapipe/hand_landmarker.task', delegate }, runningMode: 'VIDEO' as const, numHands: 1 })
        landmarker = await HandLandmarker.createFromOptions(fileset, options('GPU')).catch(() => HandLandmarker.createFromOptions(fileset, options('CPU')))
      } catch {
        if (!stopped) { setStatus('unavailable'); finish() }
        return
      }
      if (stopped) return finish()
      setStatus('running')
      loop()
    }

    function loop() {
      if (stopped) return
      frame = requestAnimationFrame(loop)
      const element = video.current, canvas = overlay.current
      if (!element || !canvas || !landmarker || element.readyState < 2 || !element.videoWidth) return
      const width = element.videoWidth, height = element.videoHeight
      canvas.width = width; canvas.height = height
      const context = canvas.getContext('2d')!
      context.clearRect(0, 0, width, height)
      const result = landmarker.detectForVideo(element, performance.now())
      const points = result.landmarks[0]
      if (!points) { samples.length = stageStart; widths.length = stageStart; widths.length = stageStart; setCount(stageStart); setHint('no_hand'); return }
      const geometry = palmGeometry(points, width, height)
      if (!geometry) { setHint('no_hand'); return }

      // Draw only what was detected: landmarks and the crop square.
      context.fillStyle = '#c9f36e'
      for (const p of points) { context.beginPath(); context.arc(p.x * width, p.y * height, 4, 0, Math.PI * 2); context.fill() }
      context.save()
      context.translate(geometry.center.x, geometry.center.y)
      context.rotate(Math.atan2(geometry.up.y, geometry.up.x) + Math.PI / 2)
      context.strokeStyle = '#c9f36e'; context.lineWidth = 3
      context.strokeRect(-geometry.side / 2, -geometry.side / 2, geometry.side, geometry.side)
      context.restore()

      if (geometry.width / width < 0.1) { samples.length = stageStart; widths.length = stageStart; setCount(stageStart); setHint('too_far'); return }
      if (geometry.ratio < 0.8 || geometry.ratio > 2.2) { samples.length = stageStart; widths.length = stageStart; setCount(stageStart); setHint('tilted'); return }
      const now = performance.now()
      if (now < pauseUntil) { setHint('vary'); return }
      const widthRatio = geometry.width / width
      const currentStage = Math.floor(samples.length / perStage)
      if (stages > 1 && currentStage === 1 && widthRatio < baseWidth * CLOSER) { setHint('closer'); return }
      if (stages > 1 && currentStage === 2 && widthRatio > baseWidth * FARTHER) { setHint('farther'); return }
      if (now - last.at < FRAME_GAP_MS) return
      const moved = Math.hypot(geometry.center.x - last.x, geometry.center.y - last.y) / width
      const first = last.at === 0
      last = { x: geometry.center.x, y: geometry.center.y, at: now }
      if (!first && moved > STEADY_PX) { samples.length = stageStart; widths.length = stageStart; setCount(stageStart); setHint('move'); return }

      const gray = cropRoi(element, geometry, scratch)
      if (roiQuality(gray) !== 'ok') { setHint('poor'); return }
      const shown = preview.current?.getContext('2d')
      if (shown) {
        const image = shown.createImageData(ROI_SIZE, ROI_SIZE)
        for (let i = 0; i < gray.length; i++) image.data.set([gray[i], gray[i], gray[i], 255], i * 4)
        shown.putImageData(image, 0, 0)
      }
      samples.push(toBase64(gray)); widths.push(widthRatio)
      setCount(samples.length); setHint('hold')
      if (samples.length >= needed) { finish(); done.current(samples); return }
      if (samples.length % perStage === 0) {
        if (samples.length === perStage) baseWidth = widths.reduce((a, b) => a + b, 0) / widths.length
        stageStart = samples.length; pauseUntil = now + PAUSE_MS; last = { x: 0, y: 0, at: 0 }
        setStage(samples.length / perStage)
      }
    }

    start()
    return finish
  }, [needed, stages])

  const hints: Record<Hint, string> = {
    loading: 'Starting the camera…',
    no_hand: 'Show your open palm to the camera.',
    too_far: 'Move your hand closer.',
    tilted: 'Hold your palm flat and facing the camera.',
    move: 'Hold still.',
    poor: 'Improve the lighting and hold your palm still.',
    hold: 'Hold still…',
    vary: 'Step done. Get ready for the next one.',
    closer: 'Move your hand closer to the camera until the palm fills more of the frame.',
    farther: 'Move your hand farther from the camera, keeping the palm in view.',
  }
  const stepTitles = ['Centre', 'Closer', 'Farther']
  if (status === 'denied') return <div className="capture-error" role="alert"><p>{t('Camera access was blocked. Allow the camera in your browser to enroll your palm.')}</p><button type="button" className="btn" onClick={onCancel}>{t('Back')}</button></div>
  if (status === 'unavailable') return <div className="capture-error" role="alert"><p>{t('Hand detection could not be loaded.')}</p><button type="button" className="btn" onClick={onCancel}>{t('Back')}</button></div>
  return <div className="capture">
    <div className="capture-stage">
      <video ref={video} playsInline muted aria-label={t('Camera preview')} />
      <canvas ref={overlay} aria-hidden="true" />
      {(hint === 'no_hand' || hint === 'loading') && status === 'running' && <div className="capture-guide" aria-hidden="true"><span>{t('Place your palm here')}</span></div>}
      {stages > 1 && <div className="capture-badge" aria-hidden="true">{stage + 1} / {stages}</div>}
    </div>
    <div className="capture-side">
      <canvas ref={preview} width={ROI_SIZE} height={ROI_SIZE} aria-label={t('Cropped palm area')} />
      {stages > 1 && (
        <ol className="capture-steps" aria-label={t('Palm positions')}>
          {stepTitles.slice(0, stages).map((title, i) => (
            <li key={title} className={i < stage ? 'done' : i === stage ? 'now' : ''} aria-current={i === stage ? 'step' : undefined}>
              <span className="capture-steps-n" aria-hidden="true">{i < stage ? '✓' : i + 1}</span>
              <span>{t(title)}</span>
            </li>
          ))}
        </ol>
      )}
      <p aria-live="polite" className="capture-hint">{t(hints[status === 'loading' ? 'loading' : hint])}</p>
      <progress max={needed} value={count} aria-label={t('Samples collected')} />
      <button type="button" className="btn btn-quiet" onClick={onCancel}>{t('Start over')}</button>
    </div>
  </div>
}
