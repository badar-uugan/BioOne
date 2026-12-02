import { useCallback, useEffect, useRef, useState } from 'react'

type CameraState = 'off' | 'starting' | 'on' | 'denied' | 'unavailable'

/** getUserMedia wrapper. Frames stay in memory; only one JPEG is sent per scan. */
export function useCamera() {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [state, setState] = useState<CameraState>('off')

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach(track => track.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
    setState('off')
  }, [])

  const start = useCallback(async (facing: 'user' | 'environment' = 'user') => {
    if (!navigator.mediaDevices?.getUserMedia) return setState('unavailable')
    setState('starting')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      })
      streamRef.current = stream
      if (videoRef.current) attachStream(videoRef.current, stream)
      setState('on')
    } catch (error) {
      setState(error instanceof DOMException && error.name === 'NotAllowedError' ? 'denied' : 'unavailable')
    }
  }, [])

  // Callback ref: the <video> may mount after the stream is ready (animated screen change).
  const attach = useCallback((el: HTMLVideoElement | null) => {
    videoRef.current = el
    if (el && streamRef.current) attachStream(el, streamRef.current)
  }, [])

  const capture = useCallback(async (maxSide = 640): Promise<Blob | null> => {
    const video = videoRef.current
    if (!video || !video.videoWidth) return null
    const scale = Math.min(1, maxSide / Math.max(video.videoWidth, video.videoHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(video.videoWidth * scale)
    canvas.height = Math.round(video.videoHeight * scale)
    canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height)
    return new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.85))
  }, [])

  useEffect(() => stop, [stop]) // always release the camera on unmount

  return { attach, state, start, stop, capture }
}

function attachStream(video: HTMLVideoElement, stream: MediaStream) {
  if (video.srcObject === stream) return
  video.srcObject = stream
  void video.play().catch(() => { /* autoplay blocked; muted+playsInline should prevent this */ })
}
