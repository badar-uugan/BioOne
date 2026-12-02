// Palm ROI extraction from MediaPipe hand landmarks. Heuristic: the model was trained on Tongji ROIs,
// whose exact cropping rule is unknown here, so webcam results are experimental.
export type Landmark = { x: number; y: number }
export type PalmGeometry = { center: { x: number; y: number }; side: number; up: { x: number; y: number }; width: number; ratio: number }

export const ROI_SIZE = 96

// Landmark indices: 0 wrist, 5 index MCP, 17 pinky MCP.
export function palmGeometry(landmarks: Landmark[], width: number, height: number): PalmGeometry | null {
  const point = (index: number) => ({ x: landmarks[index].x * width, y: landmarks[index].y * height })
  const wrist = point(0), index = point(5), pinky = point(17)
  const mid = { x: (index.x + pinky.x) / 2, y: (index.y + pinky.y) / 2 }
  const palmWidth = Math.hypot(index.x - pinky.x, index.y - pinky.y)
  const length = Math.hypot(mid.x - wrist.x, mid.y - wrist.y)
  if (palmWidth < 1 || length < 1) return null
  const up = { x: (mid.x - wrist.x) / length, y: (mid.y - wrist.y) / length }
  return {
    center: { x: mid.x - up.x * 0.6 * palmWidth, y: mid.y - up.y * 0.6 * palmWidth },
    side: palmWidth,
    up,
    width: palmWidth,
    ratio: length / palmWidth, // wrist-to-knuckle length vs knuckle width; extreme values mean a tilted or folded hand
  }
}

// Draws the rotated square into a 96x96 canvas (fingers pointing up) and returns grayscale bytes.
export function cropRoi(video: HTMLVideoElement, geometry: PalmGeometry, canvas: HTMLCanvasElement): Uint8Array {
  canvas.width = canvas.height = ROI_SIZE
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  const angle = -Math.PI / 2 - Math.atan2(geometry.up.y, geometry.up.x)
  context.setTransform(1, 0, 0, 1, 0, 0)
  context.imageSmoothingQuality = 'high'
  context.translate(ROI_SIZE / 2, ROI_SIZE / 2)
  context.rotate(angle)
  const scale = ROI_SIZE / geometry.side
  context.scale(scale, scale)
  context.translate(-geometry.center.x, -geometry.center.y)
  context.drawImage(video, 0, 0)
  context.setTransform(1, 0, 0, 1, 0, 0)
  const data = context.getImageData(0, 0, ROI_SIZE, ROI_SIZE).data
  const gray = new Uint8Array(ROI_SIZE * ROI_SIZE)
  for (let i = 0; i < gray.length; i++) gray[i] = Math.round(0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2])
  return gray
}

export function roiQuality(gray: Uint8Array): 'ok' | 'flat' | 'exposure' {
  let sum = 0
  for (const value of gray) sum += value
  const mean = sum / gray.length
  let variance = 0
  for (const value of gray) variance += (value - mean) ** 2
  if (Math.sqrt(variance / gray.length) < 8) return 'flat'
  return mean < 20 || mean > 235 ? 'exposure' : 'ok'
}

export function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}
