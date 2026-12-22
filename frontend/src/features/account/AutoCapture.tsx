import { useEffect, useRef, useState } from 'react'
import type { FaceLandmarker, HandLandmarker } from '@mediapipe/tasks-vision'
import { useLanguage } from '../../app/language'
import { cropFace, faceGeometry, faceQuality } from './faceAlign'
import { cropRoi, palmGeometry, roiQuality, toBase64 } from './palmRoi'
import { CaptureFrame, CaptureProblem, type CaptureTone } from './CaptureFrame'

const MAX_SIDE = 640
const FRAME_GAP_MS = 350
const STEADY_PX = 0.03
const MIN_PALM = 0.1 // palm width as a share of the frame width
const MIN_EYE_DISTANCE = 0.11
const MAX_YAW = 0.28
const MAX_ROLL = 18
const WARMUP_MS = 1200
const SWITCH_FRAMES = 6 // a palm or face must be seen this many frames in a row before the camera switches to it
// Palm liveness (demo, browser only): a print or a still screen cannot make a fist and open again, so no palm sample
// is taken before that. The server cannot check it. Average fingertip-to-wrist distance in palm widths. GUESS: an
// open hand is about 2, a fist about 1; tune on real hands.
const FIST = 1.25
const OPEN = 1.7
function extension(points: { x: number; y: number }[], width: number, height: number, palmWidth: number): number {
  const wx = points[0].x * width, wy = points[0].y * height
  return [8, 12, 16, 20].reduce((sum, i) => sum + Math.hypot(points[i].x * width - wx, points[i].y * height - wy), 0) / 4 / palmWidth
}

type Mode = 'palm' | 'face'

/**
 * Check-in is a queue of students at one door: the camera and the two detectors are kept alive for a few seconds
 * between attempts, so the next student does not wait for the camera and the models to start again. When nobody
 * scans for IDLE_MS the camera is released and the models are closed.
 */
type Shared = { stream: MediaStream; hands: HandLandmarker; faces: FaceLandmarker; since: number }
let shared: Shared | null = null
let idleTimer: ReturnType<typeof setTimeout> | undefined
const IDLE_MS = 6000
function releaseShared() {
  clearTimeout(idleTimer)
  if (!shared) return
  shared.stream.getTracks().forEach(track => track.stop())
  shared.hands.close(); shared.faces.close()
  shared = null
}
type Hint = 'loading' | 'none' | 'fist' | 'open' | 'many' | 'palm_far' | 'palm_tilted' | 'face_far' | 'turned' | 'level' | 'move' | 'dark' | 'bright' | 'blurry' | 'poor' | 'hold'
type Status = 'loading' | 'denied' | 'unavailable' | 'running'

function frameJpeg(video: HTMLVideoElement, canvas: HTMLCanvasElement): string {
  const scale = Math.min(1, MAX_SIDE / Math.max(video.videoWidth, video.videoHeight))
  canvas.width = Math.round(video.videoWidth * scale)
  canvas.height = Math.round(video.videoHeight * scale)
  canvas.getContext('2d')!.drawImage(video, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.9).split(',')[1]
}

/**
 * One camera, no Palm / Face switch: MediaPipe looks for an open palm first, else for one face, and the samples
 * go to `onDone` together with what was actually seen. Frames stay in the browser (palm: 96x96 grey crops,
 * face: a JPEG of the frame for the server's own detection). Two faces in view are never guessed between.
 */
export function AutoCapture({ needed, onDone, onCancel }: { needed: number; onDone: (samples: string[], modality: Mode) => void; onCancel: () => void }) {
  const { t } = useLanguage()
  const video = useRef<HTMLVideoElement>(null)
  const overlay = useRef<HTMLCanvasElement>(null)
  const [status, setStatus] = useState<Status>('loading')
  const [hint, setHint] = useState<Hint>('loading')
  const [mode, setMode] = useState<Mode>('palm')
  const [count, setCount] = useState(0)
  const done = useRef(onDone)
  useEffect(() => { done.current = onDone }, [onDone])

  useEffect(() => {
    let stopped = false
    let stream: MediaStream | undefined
    let hands: HandLandmarker | undefined
    let faces: FaceLandmarker | undefined
    let frame = 0
    const scratch = document.createElement('canvas')
    const jpegCanvas = document.createElement('canvas')
    let samples: string[] = []
    let current: Mode = 'palm'
    let palmLive: 'fist' | 'open' | 'done' = 'fist'
    let seenPalm = 0, seenFace = 0
    let last = { x: 0, y: 0, at: 0 }
    let steadySince = 0
    let warmSince = 0
    let closed = false
    const finish = () => {
      stopped = true
      if (closed) return
      closed = true
      cancelAnimationFrame(frame)
      if (shared) idleTimer = setTimeout(releaseShared, IDLE_MS) // keep the camera ready for the next student
      else stream?.getTracks().forEach(track => track.stop())
    }
    const reset = (next: Hint) => { samples = []; steadySince = 0; last = { x: 0, y: 0, at: 0 }; setCount(0); setHint(next) }

    async function start() {
      clearTimeout(idleTimer)
      if (shared) {
        hands = shared.hands; faces = shared.faces; stream = shared.stream; warmSince = shared.since
        const element = video.current!
        element.srcObject = stream
        await element.play().catch(() => undefined)
        if (stopped) return finish()
        setStatus('running')
        loop()
        return
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      } catch {
        if (!stopped) setStatus('denied')
        return
      }
      if (stopped) { stream.getTracks().forEach(track => track.stop()); return }
      const element = video.current!
      element.srcObject = stream
      await element.play().catch(() => undefined)
      try {
        const { FilesetResolver, HandLandmarker, FaceLandmarker } = await import('@mediapipe/tasks-vision')
        const fileset = await FilesetResolver.forVisionTasks('/mediapipe/wasm')
        const base = (path: string, delegate: 'GPU' | 'CPU') => ({ modelAssetPath: path, delegate })
        hands = await HandLandmarker.createFromOptions(fileset, { baseOptions: base('/mediapipe/hand_landmarker.task', 'GPU'), runningMode: 'VIDEO', numHands: 1 })
          .catch(() => HandLandmarker.createFromOptions(fileset, { baseOptions: base('/mediapipe/hand_landmarker.task', 'CPU'), runningMode: 'VIDEO', numHands: 1 }))
        faces = await FaceLandmarker.createFromOptions(fileset, { baseOptions: base('/mediapipe/face_landmarker.task', 'GPU'), runningMode: 'VIDEO', numFaces: 2 })
          .catch(() => FaceLandmarker.createFromOptions(fileset, { baseOptions: base('/mediapipe/face_landmarker.task', 'CPU'), runningMode: 'VIDEO', numFaces: 2 }))
      } catch {
        stream.getTracks().forEach(track => track.stop())
        if (!stopped) { setStatus('unavailable'); finish() }
        return
      }
      warmSince = performance.now()
      shared = { stream, hands, faces, since: warmSince }
      if (stopped) return finish()
      setStatus('running')
      loop()
    }

    function loop() {
      if (stopped) return
      frame = requestAnimationFrame(loop)
      const element = video.current, canvas = overlay.current
      if (!element || !canvas || !hands || !faces || element.readyState < 2 || !element.videoWidth) return
      const width = element.videoWidth, height = element.videoHeight
      canvas.width = width; canvas.height = height
      const context = canvas.getContext('2d')!
      context.clearRect(0, 0, width, height)
      const now = performance.now()

      // An open palm wins when both are visible; the face is only looked for when no palm is in view.
      const handPoints = hands.detectForVideo(element, now).landmarks[0]
      const palm = handPoints ? palmGeometry(handPoints, width, height) : null
      const faceResult = palm ? null : faces.detectForVideo(element, now)
      seenPalm = palm ? seenPalm + 1 : 0
      seenFace = !palm && faceResult && faceResult.faceLandmarks.length > 0 ? seenFace + 1 : 0

      if (!palm && !seenFace) { palmLive = 'fist'; if (samples.length || steadySince) reset('none'); else setHint('none'); return }
      const next: Mode = palm ? 'palm' : 'face'
      if (next !== current) {
        if ((next === 'palm' ? seenPalm : seenFace) < SWITCH_FRAMES) return // ignore a flicker
        current = next; setMode(next); palmLive = 'fist'; reset('hold')
      }

      context.fillStyle = 'rgba(255, 255, 255, .7)'
      if (current === 'palm' && palm && handPoints) {
        const dot = Math.max(2.5, width / 320)
        for (const p of handPoints) { context.beginPath(); context.arc(p.x * width, p.y * height, dot, 0, Math.PI * 2); context.fill() }
        if (palm.width / width < MIN_PALM) return reset('palm_far')
        if (palm.ratio < 0.8 || palm.ratio > 2.2) return reset('palm_tilted')
        if (palmLive !== 'done') {
          const reach = extension(handPoints, width, height, palm.width)
          if (palmLive === 'fist') { if (reach < FIST) palmLive = 'open'; return setHint('fist') }
          if (reach < OPEN) return setHint('open')
          palmLive = 'done'
        }
        if (now - last.at < FRAME_GAP_MS) return
        const moved = Math.hypot(palm.center.x - last.x, palm.center.y - last.y) / width
        const first = last.at === 0
        last = { x: palm.center.x, y: palm.center.y, at: now }
        if (!first && moved > STEADY_PX) return reset('move')
        const gray = cropRoi(element, palm, scratch)
        if (roiQuality(gray) !== 'ok') return setHint('poor')
        samples.push(toBase64(gray))
      } else if (current === 'face' && faceResult) {
        if (faceResult.faceLandmarks.length > 1) return reset('many')
        const face = faceResult.faceLandmarks[0] && faceGeometry(faceResult.faceLandmarks[0], width, height)
        if (!face) return reset('none')
        const dot = Math.max(3, width / 260)
        for (const p of face.points) { context.beginPath(); context.arc(p.x, p.y, dot, 0, Math.PI * 2); context.fill() }
        if (face.eyeDistance / width < MIN_EYE_DISTANCE) return reset('face_far')
        if (face.yaw > MAX_YAW) return reset('turned')
        if (face.roll > MAX_ROLL) return reset('level')
        if (now - last.at < FRAME_GAP_MS) return
        const moved = Math.hypot(face.center.x - last.x, face.center.y - last.y) / width
        const first = last.at === 0
        last = { x: face.center.x, y: face.center.y, at: now }
        if (!first && moved > STEADY_PX) return reset('move')
        const quality = faceQuality(cropFace(element, face, scratch))
        if (quality !== 'ok') { samples = []; steadySince = 0; setCount(0); return setHint(quality === 'dark' ? 'dark' : quality === 'bright' ? 'bright' : quality === 'blurry' ? 'blurry' : 'poor') }
        if (!steadySince) steadySince = now
        if (now - steadySince < (now - warmSince > 4000 ? 300 : WARMUP_MS)) return setHint('hold')
        samples.push(frameJpeg(element, jpegCanvas))
      } else return
      setCount(samples.length); setHint('hold')
      if (samples.length >= needed) { const how = current; const out = samples; finish(); done.current(out, how) }
    }

    start()
    return finish
  }, [needed])

  const hints: Record<Hint, string> = {
    loading: 'Starting the camera…',
    none: 'Show your open palm or look at the camera.',
    fist: 'Make a fist, then open your hand.',
    open: 'Now open your hand flat.',
    many: 'Only one face may be in view.',
    palm_far: 'Move your hand closer.',
    palm_tilted: 'Hold your palm flat and facing the camera.',
    face_far: 'Move closer to the camera.',
    turned: 'Face the camera straight on.',
    level: 'Keep your head level.',
    move: 'Hold still.',
    dark: 'Too dark. Face a window or a lamp.',
    bright: 'Too bright. Avoid strong light behind or on your face.',
    blurry: 'Image is blurry. Hold still and clean the lens.',
    poor: 'Improve the lighting and hold still.',
    hold: 'Hold still…',
  }
  if (status === 'denied') return <CaptureProblem message={t('Camera access was blocked. Allow the camera in your browser to check in.')} action={t('Back')} onAction={onCancel} />
  if (status === 'unavailable') return <CaptureProblem message={t('Hand and face detection could not be loaded.')} action={t('Back')} onAction={onCancel} />
  const shown: Hint = status === 'loading' ? 'loading' : hint
  const tone: CaptureTone = shown === 'loading' ? 'loading' : shown === 'none' || shown === 'fist' || shown === 'open' ? 'searching' : shown === 'hold' ? 'collecting' : 'adjust'
  return (
    <CaptureFrame video={video} overlay={overlay} kind={mode} tone={tone} progress={count / needed} hint={t(hints[shown])}
      detail={status === 'running' && shown !== 'loading' && shown !== 'none' ? t(mode === 'palm' ? 'Palm detected' : 'Face detected') : undefined}
      action={t('Cancel')} onAction={onCancel} />
  )
}
