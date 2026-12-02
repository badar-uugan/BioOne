// Face alignment for the ArcFace model on the server: MediaPipe face landmarks -> 112x112 RGB crop.
// The backend (backend/app/face.py) expects exactly this crop, base64 of the raw 112*112*3 RGB bytes.
export type Landmark = { x: number; y: number }
export type Point = { x: number; y: number }

export const FACE_SIZE = 112

// ArcFace reference landmarks in the 112x112 crop: left eye, right eye, nose tip, left mouth corner, right mouth corner
// ("left" is the left of the image). Same values as bioone_ai/face/align.py.
const TEMPLATE: Point[] = [
  { x: 38.2946, y: 51.6963 }, { x: 73.5318, y: 51.5014 }, { x: 56.0252, y: 71.7366 }, { x: 41.5493, y: 92.3655 }, { x: 70.7299, y: 92.2041 },
]

// Indices in the 478-point MediaPipe face mesh: iris centres (468 image-left, 473 image-right), nose tip, mouth corners.
const MESH = [468, 473, 1, 61, 291]

export type FaceGeometry = {
  points: Point[] // the five source landmarks, in video pixels
  /** Similarity transform source -> crop: x' = a x - b y + e, y' = b x + a y + f */
  a: number; b: number; e: number; f: number
  eyeDistance: number
  /** Nose offset from the eye midline as a share of the eye distance; large means the head is turned. */
  yaw: number
  /** Eye line tilt in degrees. */
  roll: number
  center: Point
}

export function faceGeometry(landmarks: Landmark[], width: number, height: number): FaceGeometry | null {
  if (landmarks.length < 478) return null // needs the iris points
  const points = MESH.map(index => ({ x: landmarks[index].x * width, y: landmarks[index].y * height }))
  // Least-squares similarity transform as one complex multiplier m = a + ib, translation t (Umeyama, 2D).
  const mean = (list: Point[]) => ({ x: list.reduce((s, p) => s + p.x, 0) / list.length, y: list.reduce((s, p) => s + p.y, 0) / list.length })
  const c = mean(points), d = mean(TEMPLATE)
  let re = 0, im = 0, norm = 0
  points.forEach((p, i) => {
    const sx = p.x - c.x, sy = p.y - c.y, tx = TEMPLATE[i].x - d.x, ty = TEMPLATE[i].y - d.y
    re += sx * tx + sy * ty
    im += sx * ty - sy * tx
    norm += sx * sx + sy * sy
  })
  if (norm < 1) return null
  const a = re / norm, b = im / norm
  const [leftEye, rightEye, nose] = points
  if (rightEye.x <= leftEye.x) return null // mirrored or upside-down mesh: never align on a flipped face
  const eyeDistance = Math.hypot(rightEye.x - leftEye.x, rightEye.y - leftEye.y)
  if (eyeDistance < 1) return null
  const midX = (leftEye.x + rightEye.x) / 2
  return {
    points, a, b, e: d.x - (a * c.x - b * c.y), f: d.y - (b * c.x + a * c.y), eyeDistance,
    yaw: Math.abs(nose.x - midX) / eyeDistance,
    roll: Math.abs((Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x) * 180) / Math.PI),
    center: c,
  }
}

/** Draws the aligned 112x112 crop into `canvas` and returns RGB bytes (no alpha). */
export function cropFace(video: HTMLVideoElement, geometry: FaceGeometry, canvas: HTMLCanvasElement): Uint8Array {
  canvas.width = canvas.height = FACE_SIZE
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.setTransform(1, 0, 0, 1, 0, 0)
  context.imageSmoothingQuality = 'high'
  context.clearRect(0, 0, FACE_SIZE, FACE_SIZE)
  // setTransform(a, b, c, d, e, f): x' = a x + c y + e, y' = b x + d y + f
  context.setTransform(geometry.a, geometry.b, -geometry.b, geometry.a, geometry.e, geometry.f)
  context.drawImage(video, 0, 0)
  context.setTransform(1, 0, 0, 1, 0, 0)
  const rgba = context.getImageData(0, 0, FACE_SIZE, FACE_SIZE).data
  const rgb = new Uint8Array(FACE_SIZE * FACE_SIZE * 3)
  for (let i = 0, j = 0; i < rgba.length; i += 4) { rgb[j++] = rgba[i]; rgb[j++] = rgba[i + 1]; rgb[j++] = rgba[i + 2] }
  return rgb
}

/** Same sanity gate as the server (bioone_ai.face.infer.quality), so a bad crop is caught before upload. */
export function faceQuality(rgb: Uint8Array): 'ok' | 'dark' | 'bright' | 'flat' | 'blurry' {
  const n = FACE_SIZE * FACE_SIZE
  const gray = new Float32Array(n)
  let sum = 0
  for (let i = 0; i < n; i++) { gray[i] = (rgb[i * 3] + rgb[i * 3 + 1] + rgb[i * 3 + 2]) / 3; sum += gray[i] }
  const mean = sum / n
  let variance = 0
  for (const v of gray) variance += (v - mean) ** 2
  if (mean < 45) return 'dark'
  if (mean > 215) return 'bright'
  if (Math.sqrt(variance / n) < 25) return 'flat'
  const spread = (diffs: number[]) => { const m = diffs.reduce((s, v) => s + v, 0) / diffs.length; return diffs.reduce((s, v) => s + (v - m) ** 2, 0) / diffs.length }
  const vertical: number[] = [], horizontal: number[] = []
  for (let y = 0; y < FACE_SIZE; y++) for (let x = 0; x < FACE_SIZE; x++) {
    if (y + 1 < FACE_SIZE) vertical.push(gray[(y + 1) * FACE_SIZE + x] - gray[y * FACE_SIZE + x])
    if (x + 1 < FACE_SIZE) horizontal.push(gray[y * FACE_SIZE + x + 1] - gray[y * FACE_SIZE + x])
  }
  return spread(vertical) + spread(horizontal) < 30 ? 'blurry' : 'ok'
}
