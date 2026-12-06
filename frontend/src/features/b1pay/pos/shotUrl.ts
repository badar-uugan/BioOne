/**
 * The sample the customer just held up, as an image that can be shown while the server checks it. The face sample is
 * already a JPEG; the palm sample is a raw 96x96 grayscale crop, so it is painted to a canvas first. It stays in this
 * browser tab: nothing here is uploaded or stored.
 */
export function shotUrl(kind: 'palm' | 'face', sample: string | undefined): string | undefined {
  if (!sample) return undefined
  if (kind === 'face') return `data:image/jpeg;base64,${sample}`
  try {
    const bytes = atob(sample)
    const side = Math.round(Math.sqrt(bytes.length))
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = side
    const context = canvas.getContext('2d')!
    const image = context.createImageData(side, side)
    for (let i = 0; i < side * side; i++) {
      const v = bytes.charCodeAt(i)
      image.data[i * 4] = v; image.data[i * 4 + 1] = v; image.data[i * 4 + 2] = v; image.data[i * 4 + 3] = 255
    }
    context.putImageData(image, 0, 0)
    return canvas.toDataURL('image/png')
  } catch {
    return undefined
  }
}
