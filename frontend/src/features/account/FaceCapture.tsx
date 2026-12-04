import { useEffect, useRef, useState } from 'react'
import type { FaceLandmarker } from '@mediapipe/tasks-vision'
import { useLanguage } from '../../app/language'
import { cropFace, faceGeometry, faceQuality, FACE_SIZE } from './faceAlign'

const MAX_SIDE = 640 // same limit as the backend: smaller uploads, faster detection, aspect ratio kept

/** Current video frame as base64 JPEG (no data: prefix), long side reduced to MAX_SIDE. */
function frameJpeg(video: HTMLVideoElement, canvas: HTMLCanvasElement): string {
  const scale = Math.min(1, MAX_SIDE / Math.max(video.videoWidth, video.videoHeight))
  canvas.width = Math.round(video.videoWidth * scale)
  canvas.height = Math.round(video.videoHeight * scale)
  canvas.getContext('2d')!.drawImage(video, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.9).split(',')[1]
}

type Hint = 'loading' | 'dark' | 'bright' | 'blurry' | 'no_face' | 'many' | 'too_far' | 'turned' | 'tilted' | 'move' | 'poor' | 'hold'
type Status = 'loading' | 'denied' | 'unavailable' | 'running'

const FRAME_GAP_MS = 350
const STEADY_PX = 0.03 // allowed face movement between samples, as a fraction of frame width
const MIN_EYE_DISTANCE = 0.11 // eye distance as a share of frame width; smaller means too far away
const MAX_YAW = 0.28 // nose offset from the eye midline / eye distance
const MAX_ROLL = 18 // degrees
const WARMUP_MS = 1200 // the camera's auto-exposure needs a moment; good frames only count after this steady hold

// Opens the camera, finds one face with MediaPipe (guidance only: one face, close enough, facing the camera, steady)
// and collects `needed` steady frames. Each sample is a JPEG of the camera frame, long side <= 640 px. The server runs
// YuNet detection, quality checks, alignment and SFace embedding; raw frames are never stored there.
export function FaceCapture({ needed, onDone, onCancel, onSignal }: { needed: number; onDone: (samples: string[]) => void; onCancel: () => void; onSignal?: (signal: 'too_far' | 'denied' | 'ready') => void }) {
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
  const done = useRef(onDone)
  useEffect(() => { done.current = onDone }, [onDone])

  useEffect(() => {
    let stopped = false
    let stream: MediaStream | undefined
    let landmarker: FaceLandmarker | undefined
    let frame = 0
    const scratch = document.createElement('canvas')
    const jpegCanvas = document.createElement('canvas')
    const samples: string[] = []
    let last = { x: 0, y: 0, at: 0 }
    let steadySince = 0

    let closed = false
    const finish = () => {
      stopped = true
      if (closed) return
      closed = true
      cancelAnimationFrame(frame)
      stream?.getTracks().forEach(track => track.stop()) // the camera stops as soon as capture ends
      landmarker?.close()
    }
    const restart = (next: Hint) => { samples.length = 0; steadySince = 0; setCount(0); setHint(next) }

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
        const { FilesetResolver, FaceLandmarker } = await import('@mediapipe/tasks-vision')
        const fileset = await FilesetResolver.forVisionTasks('/mediapipe/wasm')
        const options = (delegate: 'GPU' | 'CPU') => ({ baseOptions: { modelAssetPath: '/mediapipe/face_landmarker.task', delegate }, runningMode: 'VIDEO' as const, numFaces: 2 })
        landmarker = await FaceLandmarker.createFromOptions(fileset, options('GPU')).catch(() => FaceLandmarker.createFromOptions(fileset, options('CPU')))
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
      if (result.faceLandmarks.length === 0) return restart('no_face')
      if (result.faceLandmarks.length > 1) return restart('many') // never guess between two people
      const geometry = faceGeometry(result.faceLandmarks[0], width, height)
      if (!geometry) return restart('no_face')

      // Draw only what was detected: the five alignment points.
      context.fillStyle = '#c9f36e'
      for (const p of geometry.points) { context.beginPath(); context.arc(p.x, p.y, 5, 0, Math.PI * 2); context.fill() }

      if (geometry.eyeDistance / width < MIN_EYE_DISTANCE) return restart('too_far')
      if (geometry.yaw > MAX_YAW) return restart('turned')
      if (geometry.roll > MAX_ROLL) return restart('tilted')
      const now = performance.now()
      if (now - last.at < FRAME_GAP_MS) return
      const moved = Math.hypot(geometry.center.x - last.x, geometry.center.y - last.y) / width
      const first = last.at === 0
      last = { x: geometry.center.x, y: geometry.center.y, at: now }
      if (!first && moved > STEADY_PX) return restart('move')

      const rgb = cropFace(element, geometry, scratch)
      const quality = faceQuality(rgb)
      if (quality !== 'ok') { samples.length = 0; steadySince = 0; setCount(0); return setHint(quality === 'dark' ? 'dark' : quality === 'bright' ? 'bright' : quality === 'blurry' ? 'blurry' : 'poor') }
      if (!steadySince) steadySince = now
      if (now - steadySince < WARMUP_MS) return setHint('hold')
      const shown = preview.current?.getContext('2d')
      if (shown) {
        const image = shown.createImageData(FACE_SIZE, FACE_SIZE)
        for (let i = 0; i < FACE_SIZE * FACE_SIZE; i++) image.data.set([rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2], 255], i * 4)
        shown.putImageData(image, 0, 0)
      }
      samples.push(frameJpeg(element, jpegCanvas))
      setCount(samples.length); setHint('hold')
      if (samples.length >= needed) { finish(); done.current(samples) }
    }

    start()
    return finish
  }, [needed])

  const hints: Record<Hint, string> = {
    loading: 'Starting the camera…',
    no_face: 'Look straight at the camera.',
    many: 'Only one face may be in view.',
    too_far: 'Move closer to the camera.',
    turned: 'Face the camera straight on.',
    tilted: 'Keep your head level.',
    move: 'Hold still.',
    dark: 'Too dark. Face a window or a lamp.',
    bright: 'Too bright. Avoid strong light behind or on your face.',
    blurry: 'Image is blurry. Hold still and clean the lens.',
    poor: 'Improve the lighting and hold still. Remove sunglasses or a mask.',
    hold: 'Hold still…',
  }
  if (status === 'denied') return <div className="capture-error" role="alert"><p>{t('Camera access was blocked. Allow the camera in your browser to enroll your face.')}</p><button type="button" className="btn" onClick={onCancel}>{t('Back')}</button></div>
  if (status === 'unavailable') return <div className="capture-error" role="alert"><p>{t('Face detection could not be loaded.')}</p><button type="button" className="btn" onClick={onCancel}>{t('Back')}</button></div>
  return <div className="capture">
    <div className="capture-stage">
      <video ref={video} playsInline muted aria-label={t('Camera preview')} />
      <canvas ref={overlay} aria-hidden="true" />
    </div>
    <div className="capture-side">
      <canvas ref={preview} width={FACE_SIZE} height={FACE_SIZE} aria-label={t('Aligned face crop')} />
      <p aria-live="polite" className="capture-hint">{t(hints[status === 'loading' ? 'loading' : hint])}</p>
      <progress max={needed} value={count} aria-label={t('Samples collected')} />
      <button type="button" className="btn" onClick={onCancel}>{t('Cancel')}</button>
    </div>
  </div>
}
