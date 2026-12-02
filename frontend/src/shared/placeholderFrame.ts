/** Demo-only stand-in for a camera frame (no camera, or simulated enrollment). Clearly synthetic. */
export function placeholderFrame(): Promise<Blob | null> {
  const canvas = document.createElement('canvas')
  canvas.width = 480
  canvas.height = 360
  const ctx = canvas.getContext('2d')
  if (!ctx) return Promise.resolve(null)
  const gradient = ctx.createLinearGradient(0, 0, 480, 360)
  gradient.addColorStop(0, '#173a74')
  gradient.addColorStop(1, '#0b1a33')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 480, 360)
  for (let i = 0; i < 600; i++) { // noise so the JPEG is a realistic size
    ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.12})`
    ctx.fillRect(Math.random() * 480, Math.random() * 360, 2, 2)
  }
  ctx.fillStyle = '#d7e5ff'
  ctx.font = '600 22px sans-serif'
  ctx.fillText('B1Pay demo frame · not a biometric', 70, 190)
  return new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9))
}
