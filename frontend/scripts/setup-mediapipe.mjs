// Copies the MediaPipe wasm runtime and downloads the hand landmarker and face detector models into public/mediapipe.
// Runs before `npm run dev` and `npm run build`. The output is git-ignored.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'

const out = 'public/mediapipe'
mkdirSync(out, { recursive: true })
cpSync('node_modules/@mediapipe/tasks-vision/wasm', `${out}/wasm`, { recursive: true })

const MODELS = [
  { file: 'hand_landmarker.task', url: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task', size: '~8 MB' },
  // Face detector for the B1Pay POS auto-detect (palm or face). Optional: the POS falls back to buttons without it.
  { file: 'blaze_face_short_range.tflite', url: 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite', size: '~0.2 MB' },
  // Face landmarks for real face enrollment/identification (aligns the crop for the server's ArcFace model).
  { file: 'face_landmarker.task', url: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task', size: '~3.8 MB' },
]
for (const model of MODELS) {
  if (existsSync(`${out}/${model.file}`)) continue
  console.log(`Downloading ${model.file} (${model.size})…`)
  const response = await fetch(model.url)
  if (!response.ok) throw new Error(`Model download failed: ${model.file} ${response.status}`)
  writeFileSync(`${out}/${model.file}`, Buffer.from(await response.arrayBuffer()))
}
