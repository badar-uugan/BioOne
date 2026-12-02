import { useEffect, useRef, useState } from 'react'
import type { FaceDetector, HandLandmarker } from '@mediapipe/tasks-vision'
import { Hand, ScanFace } from 'lucide-react'
import { palmGeometry } from '../../account/palmRoi'
import { useB1payLanguage } from '../i18n'
import type { Modality } from '../data/types'

export type Detected = { modality: Modality; hand?: 'left' | 'right' }

const STABLE_FRAMES = 5 // the same answer this many checks in a row (~0.6 s) before switching
const CHECK_EVERY_MS = 120
const MIN_PALM_WIDTH = 0.08 // palm width as a share of the frame; smaller means the hand is too far away
const MIN_FACE_SCORE = 0.6

/**
 * Watches the camera with MediaPipe (hands + face) and reports what the customer is showing.
 * A hand wins over a face, because palm is the method with a real recognition model.
 * Nothing leaves the browser here: this step only decides which recognition flow to start.
 */
export function Detector({ onDetect, onUnavailable }: { onDetect: (found: Detected) => void; onUnavailable: () => void }) {
  const { t } = useB1payLanguage()
  const video = useRef<HTMLVideoElement>(null)
  const [seeing, setSeeing] = useState<Detected | null>(null)
  const [ready, setReady] = useState(false)
  const callbacks = useRef({ onDetect, onUnavailable })
  useEffect(() => { callbacks.current = { onDetect, onUnavailable } })

  useEffect(() => {
    let stopped = false
    let stream: MediaStream | undefined
    let hands: HandLandmarker | undefined
    let faces: FaceDetector | undefined
    let timer = 0
    let streak: { key: string; count: number } = { key: '', count: 0 }

    const finish = () => {
      stopped = true
      window.clearTimeout(timer)
      stream?.getTracks().forEach(track => track.stop())
      hands?.close()
      faces?.close()
    }

    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      } catch {
        if (!stopped) callbacks.current.onUnavailable()
        return
      }
      if (stopped) return finish()
      const element = video.current!
      element.srcObject = stream
      await element.play().catch(() => undefined)
      try {
        const { FilesetResolver, HandLandmarker, FaceDetector } = await import('@mediapipe/tasks-vision')
        const fileset = await FilesetResolver.forVisionTasks('/mediapipe/wasm')
        const base = (path: string, delegate: 'GPU' | 'CPU') => ({ modelAssetPath: path, delegate })
        hands = await HandLandmarker.createFromOptions(fileset, { baseOptions: base('/mediapipe/hand_landmarker.task', 'GPU'), runningMode: 'VIDEO', numHands: 1 })
          .catch(() => HandLandmarker.createFromOptions(fileset, { baseOptions: base('/mediapipe/hand_landmarker.task', 'CPU'), runningMode: 'VIDEO', numHands: 1 }))
        // Face model is optional: without it the terminal still detects hands.
        faces = await FaceDetector.createFromOptions(fileset, { baseOptions: base('/mediapipe/blaze_face_short_range.tflite', 'CPU'), runningMode: 'VIDEO', minDetectionConfidence: MIN_FACE_SCORE })
          .catch(() => undefined)
      } catch {
        if (!stopped) { finish(); callbacks.current.onUnavailable() }
        return
      }
      if (stopped) return finish()
      setReady(true)
      check()
    }

    function check() {
      if (stopped) return
      timer = window.setTimeout(check, CHECK_EVERY_MS)
      const element = video.current
      if (!element || !hands || element.readyState < 2 || !element.videoWidth) return
      const now = performance.now()
      let found: Detected | null = null
      const handResult = hands.detectForVideo(element, now)
      const points = handResult.landmarks[0]
      if (points) {
        const geometry = palmGeometry(points, element.videoWidth, element.videoHeight)
        if (geometry && geometry.width / element.videoWidth >= MIN_PALM_WIDTH) {
          // MediaPipe labels the subject's own hand when the frame is not mirrored (ours is not).
          const label = handResult.handedness[0]?.[0]?.categoryName
          found = { modality: 'palm', hand: label === 'Left' ? 'left' : label === 'Right' ? 'right' : undefined }
        }
      }
      if (!found && faces) {
        const face = faces.detectForVideo(element, now).detections[0]
        if (face && (face.categories[0]?.score ?? 0) >= MIN_FACE_SCORE) found = { modality: 'face' }
      }
      const key = found ? `${found.modality}:${found.hand ?? ''}` : ''
      streak = key === streak.key ? { key, count: streak.count + 1 } : { key, count: 1 }
      setSeeing(found)
      if (found && streak.count >= STABLE_FRAMES) {
        finish() // release the camera before the recognition step opens it again
        callbacks.current.onDetect(found)
      }
    }

    void start()
    return finish
  }, [])

  const label = !ready ? t('Starting the camera…')
    : !seeing ? t('Show your palm or face to the camera')
      : seeing.modality === 'face' ? t('Face detected…')
        : seeing.hand === 'left' ? t('Left hand detected…') : seeing.hand === 'right' ? t('Right hand detected…') : t('Hand detected…')

  return (
    <div className="pos-viewfinder pos-detector" data-seeing={seeing?.modality ?? 'none'}>
      <video ref={video} muted playsInline aria-hidden="true" />
      <div className="pos-detect-icons" aria-hidden="true">
        <span className={seeing?.modality === 'palm' ? 'is-on' : undefined}><Hand size={30} strokeWidth={1.4} /></span>
        <span className={seeing?.modality === 'face' ? 'is-on' : undefined}><ScanFace size={30} strokeWidth={1.4} /></span>
      </div>
      <p className="pos-vf-status" aria-live="polite">{label}</p>
    </div>
  )
}
