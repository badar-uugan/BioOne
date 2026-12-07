export type VectorAnchors = Record<
  'palm' | 'face' | 'hub' | 'hubTag' | 'palmVector' | 'faceVector' | 'palmGone' | 'faceGone',
  [number, number]
>

export function mountVectorScene(
  canvas: HTMLCanvasElement,
  handlers: {
    onReady: (ready: boolean) => void
    onStage: (stage: number) => void
    onLayout: (layout: { vertical: boolean; anchors: VectorAnchors }) => void
  },
): () => void
