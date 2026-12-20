import { useEffect, useRef } from 'react'
import { useReducedMotion } from 'motion/react'
import { useLocation } from 'react-router-dom'

/**
 * Props for the keyed `motion.main` of a dashboard shell. A tab switch cross-fades; going deeper
 * (list to detail) enters from the right and going back from the left, so the way in and out is the same path.
 */
export function usePageMotion() {
  const { pathname } = useLocation()
  const reduce = useReducedMotion()
  const depth = pathname.split('/').filter(Boolean).length
  const previous = useRef(depth)
  const direction = Math.sign(depth - previous.current)
  useEffect(() => { previous.current = depth }, [depth])
  return {
    initial: reduce ? false : { opacity: 0, x: direction * 24, y: direction ? 0 : 6 },
    animate: { opacity: 1, x: 0, y: 0 },
    transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] },
  } as const
}
