/** Square 160 px JPEG from a picture (centre crop), small enough for the 200 KB server limit. */
export function squareAvatar(source: CanvasImageSource, width: number, height: number): string {
  const size = 160
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const side = Math.min(width, height)
  canvas.getContext('2d')!.drawImage(source, (width - side) / 2, (height - side) / 2, side, side, 0, 0, size, size)
  return canvas.toDataURL('image/jpeg', 0.85)
}

export async function fileToAvatar(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file)
  return squareAvatar(bitmap, bitmap.width, bitmap.height)
}
