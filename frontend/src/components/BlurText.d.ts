import type { ReactElement } from 'react'

export default function BlurText(props: {
  as?: 'p' | 'span'
  text: string
  delay?: number
  distance?: number
  stepDuration?: number
}): ReactElement
