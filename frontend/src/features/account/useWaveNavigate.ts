import { useEffect, useRef, useState } from 'react'
import { useNavigate, type NavigateOptions } from 'react-router-dom'
import { sweepFrom, sweepPage } from '../../components/liquid-glass/glass-sweep'

/** The wave's colours: deep, vivid, light and pale blue. */
const WAVE_BLUE = ['#0b3fb8', '#0a6cff', '#5aa9ff', '#d6e9ff']
/** How long the button's success is read before the wave leaves it. */
const SUCCESS_MS = 1100

/**
 * After an Action Button's success, opens the next page behind a blue wave that leaves the button (put `button` on it as
 * its ref). Without a wave (reduced motion, no WebGL) the page opens plainly. Used by sign-in and by the end of registration.
 */
export function useWaveNavigate() {
  const navigate = useNavigate()
  const button = useRef<HTMLButtonElement>(null)
  const [target, setTarget] = useState<{ to: string; options?: NavigateOptions } | null>(null)
  useEffect(() => {
    if (!target) return
    const open = () => navigate(target.to, { ...target.options, flushSync: true })
    const leave = () => {
      const from = button.current
      if (!from || !sweepPage({ ...sweepFrom(from, 'center'), colors: WAVE_BLUE, work: Promise.resolve(), change: open })) void open()
    }
    let timer = 0
    // Counted from the frame that shows the success: signing in redraws the navbar, which can hold that frame back.
    const frame = requestAnimationFrame(() => { timer = window.setTimeout(leave, SUCCESS_MS) })
    return () => { cancelAnimationFrame(frame); window.clearTimeout(timer) }
  }, [target, navigate])
  return { button, waveTo: (to: string, options?: NavigateOptions) => setTarget({ to, options }) }
}
