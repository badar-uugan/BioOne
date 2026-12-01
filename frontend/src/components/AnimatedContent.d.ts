import type { HTMLAttributes, ReactElement, ReactNode } from 'react'

interface AnimatedContentProps extends HTMLAttributes<HTMLElement> {
  as?: 'div' | 'dl' | 'header'
  children?: ReactNode
  container?: string | HTMLElement | Window
  distance?: number
  direction?: 'vertical' | 'horizontal'
  reverse?: boolean
  duration?: number
  ease?: string
  initialOpacity?: number
  animateOpacity?: boolean
  scale?: number
  blur?: number
  rotate?: number
  tilt?: number
  wipe?: 'none' | 'up' | 'down' | 'left' | 'right' | 'center'
  threshold?: number
  delay?: number
  stagger?: number
  staggerFrom?: 'start' | 'end' | 'center' | 'edges' | 'random'
  trigger?: 'scroll' | 'mount'
  once?: boolean
  scrub?: boolean | number
  disappearAfter?: number
  disappearDuration?: number
  disappearEase?: string
  onStart?: () => void
  onComplete?: () => void
  onDisappearanceComplete?: () => void
}

export default function AnimatedContent(props: AnimatedContentProps): ReactElement
