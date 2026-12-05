import { useEffect, useLayoutEffect, useRef } from 'react'
import gsap from 'gsap'

/**
 * The blue wave over the POS terminal.
 *   search  a soft wave keeps rolling in from the right while the server looks for the customer
 *   cover   it sweeps across the whole terminal; `onCovered` fires once the screen is hidden
 *   off     it slides on and fades away, revealing whatever the terminal shows next
 * Decoration only: it never decides anything, and it is hidden from assistive technology.
 */
export type WaveMode = 'off' | 'search' | 'cover'

// The wave is wider than the terminal; its curved leading edge sits LEAD of the way in from its left side.
const WIDTH = 1.7
const LEAD = 0.2

export function RecognitionWave({ mode, onCovered }: { mode: WaveMode; onCovered?: () => void }) {
  const root = useRef<HTMLDivElement>(null)
  const wave = useRef<HTMLDivElement>(null)
  const covered = useRef(onCovered)
  useEffect(() => { covered.current = onCovered })
  const previous = useRef<WaveMode>('off')

  useLayoutEffect(() => {
    const box = root.current, el = wave.current
    if (!box || !el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const w = () => box.offsetWidth
    // x where the leading edge sits at a given share of the terminal width (0 = left edge, 1 = right edge).
    const edgeAt = (share: number) => share * w() - LEAD * WIDTH * w()
    const from = previous.current

    const ctx = gsap.context(() => {
      gsap.killTweensOf(el)
      if (mode === 'search') {
        gsap.set(el, { opacity: 0, x: edgeAt(1.05) })
        if (reduce) { gsap.to(el, { opacity: 0.45, duration: 0.3 }); return }
        gsap.to(el, { opacity: 0.85, duration: 0.6, ease: 'sine.out' })
        gsap.to(el, { x: () => edgeAt(0.58), duration: 1.5, ease: 'sine.inOut', repeat: -1, yoyo: true })
      } else if (mode === 'cover') {
        if (reduce) {
          gsap.to(el, { x: edgeAt(-0.22), opacity: 1, duration: 0.25, onComplete: () => covered.current?.() })
          return
        }
        gsap.to(el, { opacity: 1, duration: 0.3, ease: 'sine.out' })
        gsap.to(el, { x: () => edgeAt(-0.22), duration: 0.85, ease: 'power3.inOut', onComplete: () => covered.current?.() })
      } else if (from === 'cover') {
        // Fade transition: the wave keeps travelling left while it dissolves, so the next screen appears under it.
        gsap.to(el, { x: () => edgeAt(-0.75), opacity: 0, duration: reduce ? 0.2 : 0.7, ease: 'power2.out' })
      } else {
        gsap.to(el, { opacity: 0, duration: 0.35, ease: 'sine.out' })
      }
    }, box)
    // kill, not revert: the next mode continues from wherever the wave is now.
    return () => ctx.kill()
  }, [mode])
  // Recorded after the layout effect (and after StrictMode's second run of it), so `from` above stays accurate.
  useEffect(() => { previous.current = mode }, [mode])

  return (
    <div ref={root} className="pos-wave" aria-hidden="true">
      <div ref={wave} className="pos-wave-body" style={{ width: `${WIDTH * 100}%` }}>
        {/* Glow first, then the sharper body on top: soft blurred edges without a hard line. */}
        <svg className="pos-wave-glow" viewBox="0 0 170 100" preserveAspectRatio="none"><path d={PATH} fill="url(#pos-wave-fill)" /></svg>
        <svg className="pos-wave-shape" viewBox="0 0 170 100" preserveAspectRatio="none">
          <defs>
            <linearGradient id="pos-wave-fill" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stopColor="#5fd0ff" stopOpacity=".95" />
              <stop offset=".16" stopColor="#2f8cff" />
              <stop offset=".45" stopColor="#1f5fff" />
              <stop offset="1" stopColor="#1a3fe0" />
            </linearGradient>
          </defs>
          <path d={PATH} fill="url(#pos-wave-fill)" />
        </svg>
      </div>
    </div>
  )
}

// Leading edge around x = 34 (LEAD x 170): a slow S-curve from top to bottom, then the solid body to the right.
const PATH = 'M48 0 C 30 18, 22 34, 32 52 S 44 82, 30 100 L 170 100 L 170 0 Z'
