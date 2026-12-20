import type { CSSProperties, ReactElement } from 'react'

export default function ParticleRays(props: {
  color?: string
  particleColor?: string
  intensity?: number
  spread?: number
  length?: number
  originX?: number
  angle?: number
  rayCount?: number
  particleCount?: number
  particleSize?: number
  speed?: number
  sparkle?: number
  hoverRadius?: number
  rippleStrength?: number
  rippleSpeed?: number
  intro?: boolean
  introDuration?: number
  lightMode?: boolean
  className?: string
  style?: CSSProperties
}): ReactElement
