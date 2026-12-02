import { useCallback, useEffect, useRef, useState } from 'react'
// Camera hook + basic quality gate for the face step (palm uses PalmCapture + MediaPipe).

export type CameraState = 'off' | 'starting' | 'on' | 'denied' | 'unavailable'

/** Camera for the enrollment step. Frames stay in memory until the account is created. */
export function useEnrollCamera() {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [state, setState] = useState<CameraState>('off')

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach(track => track.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
    setState('off')
  }, [])

  const start = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) return setState('unavailable')
    setState('starting')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false,
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        void videoRef.current.play().catch(() => undefined)
      }
      setState('on')
    } catch (error) {
      setState(error instanceof DOMException && error.name === 'NotAllowedError' ? 'denied' : 'unavailable')
    }
  }, [])

  const attach = useCallback((element: HTMLVideoElement | null) => {
    videoRef.current = element
    if (element && streamRef.current) {
      element.srcObject = streamRef.current
      void element.play().catch(() => undefined)
    }
  }, [])

  /** Grab the current frame as a JPEG plus a basic quality reading. */
  const grab = useCallback(async (): Promise<Frame | null> => {
    const video = videoRef.current
    if (!video || !video.videoWidth) return null
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(video, 0, 0)
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.92))
    if (!blob) return null
    return { blob, preview: canvas.toDataURL('image/jpeg', 0.6), quality: measureQuality(canvas) }
  }, [])

  useEffect(() => () => streamRef.current?.getTracks().forEach(track => track.stop()), [])

  return { state, start, stop, attach, grab }
}

export type Quality = { brightness: number; sharpness: number; issue: 'dark' | 'bright' | 'blurry' | null }
export type Frame = { blob: Blob; preview: string; quality: Quality; simulated?: boolean }

// Thresholds are guesses tuned on a laptop webcam. This is only a capture-quality gate;
// hand/face detection, ROI and liveness belong to the AI engine (not built yet).
const MIN_BRIGHTNESS = 55
const MAX_BRIGHTNESS = 215
const MIN_SHARPNESS = 3.5

/** Mean brightness and mean absolute Laplacian on a 160px-wide grayscale copy. */
export function measureQuality(source: HTMLCanvasElement): Quality {
  const w = 160
  const h = Math.max(1, Math.round((source.height / source.width) * w))
  const small = document.createElement('canvas')
  small.width = w
  small.height = h
  const ctx = small.getContext('2d', { willReadFrequently: true })
  if (!ctx) return { brightness: 0, sharpness: 0, issue: null }
  ctx.drawImage(source, 0, 0, w, h)
  const { data } = ctx.getImageData(0, 0, w, h)
  const gray = new Float32Array(w * h)
  let sum = 0
  for (let i = 0; i < w * h; i++) {
    const v = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]
    gray[i] = v
    sum += v
  }
  let lap = 0
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      lap += Math.abs(4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - w] - gray[i + w])
    }
  }
  const brightness = sum / (w * h)
  const sharpness = lap / ((w - 2) * (h - 2))
  const issue = brightness < MIN_BRIGHTNESS ? 'dark' : brightness > MAX_BRIGHTNESS ? 'bright' : sharpness < MIN_SHARPNESS ? 'blurry' : null
  return { brightness: Math.round(brightness), sharpness: Math.round(sharpness * 10) / 10, issue }
}
