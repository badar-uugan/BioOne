// Copies the MediaPipe wasm runtime and downloads the hand landmarker model into public/mediapipe.
// Runs before `npm run dev` and `npm run build`. The output is git-ignored.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'

const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'
const out = 'public/mediapipe'
mkdirSync(out, { recursive: true })
cpSync('node_modules/@mediapipe/tasks-vision/wasm', `${out}/wasm`, { recursive: true })

if (!existsSync(`${out}/hand_landmarker.task`)) {
  console.log('Downloading hand_landmarker.task (~8 MB)…')
  const response = await fetch(MODEL_URL)
  if (!response.ok) throw new Error(`Model download failed: ${response.status}`)
  writeFileSync(`${out}/hand_landmarker.task`, Buffer.from(await response.arrayBuffer()))
}
