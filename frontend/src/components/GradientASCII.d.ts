import type { HTMLAttributes, ReactElement } from 'react'

interface GradientASCIIProps extends HTMLAttributes<HTMLDivElement> {
  shape?: 'horizon' | 'pinch' | 'rise' | 'eclipse'
  characters?: string
  density?: number
  glyphOpacity?: number
  depthOfField?: number
  softness?: number
  scale?: number
  flow?: number
  grain?: number
  variation?: number
  scrambleRadius?: number
  intro?: boolean
  colors?: string[]
  lightMode?: boolean
  cellSize?: number
  speed?: number
  glow?: number
  flicker?: number
  gradientOpacity?: number
  mouseInteraction?: boolean
  clickEffect?: 'none' | 'wave' | 'burst'
  dpr?: number
}

export default function GradientASCII(props: GradientASCIIProps): ReactElement
