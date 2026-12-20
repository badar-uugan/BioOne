export function mountBiometricScene(
  canvas: HTMLCanvasElement,
  onReady: (ready: boolean) => void,
): { dispose: () => void; pause: (paused: boolean) => void }
