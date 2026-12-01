import { useEffect, useLayoutEffect, useRef } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

// Adapted from React Bits AnimatedContent.
gsap.registerPlugin(ScrollTrigger)

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

const wipes = {
  up: 'linear-gradient(to top, #000 calc(var(--ac-wipe) * 140% - 40%), transparent calc(var(--ac-wipe) * 140%))',
  down: 'linear-gradient(to bottom, #000 calc(var(--ac-wipe) * 140% - 40%), transparent calc(var(--ac-wipe) * 140%))',
  left: 'linear-gradient(to left, #000 calc(var(--ac-wipe) * 140% - 40%), transparent calc(var(--ac-wipe) * 140%))',
  right: 'linear-gradient(to right, #000 calc(var(--ac-wipe) * 140% - 40%), transparent calc(var(--ac-wipe) * 140%))',
  center: 'radial-gradient(farthest-corner at 50% 50%, #000 calc(var(--ac-wipe) * 140% - 40%), transparent calc(var(--ac-wipe) * 140%))',
}

export default function AnimatedContent({
  as: Element = 'div', children, container, distance = 100, direction = 'vertical', reverse = false,
  duration = 0.8, ease = 'power3.out', initialOpacity = 0, animateOpacity = true, scale = 1,
  blur = 0, rotate = 0, tilt = 0, wipe = 'none', threshold = 0.1, delay = 0,
  stagger = 0, staggerFrom = 'start', trigger = 'scroll', once = true, scrub = false,
  disappearAfter = 0, disappearDuration = 0.5, disappearEase = 'power3.in',
  onStart, onComplete, onDisappearanceComplete, ...props
}) {
  const ref = useRef(null)
  const callbacks = useRef({ onStart, onComplete, onDisappearanceComplete })

  useIsomorphicLayoutEffect(() => {
    callbacks.current = { onStart, onComplete, onDisappearanceComplete }
  }, [onStart, onComplete, onDisappearanceComplete])

  useIsomorphicLayoutEffect(() => {
    const element = ref.current
    if (!element) return

    const scroller = typeof container === 'string' ? document.querySelector(container) : container
    const media = gsap.matchMedia(element)

    media.add({ motion: '(prefers-reduced-motion: no-preference)', reduced: '(prefers-reduced-motion: reduce)' }, (context) => {
      if (!context.conditions.motion) {
        callbacks.current.onComplete?.()
        return
      }

      const targets = stagger > 0 && element.children.length ? Array.from(element.children) : [element]
      const horizontal = direction === 'horizontal'
      const axis = horizontal ? 'x' : 'y'
      const offset = reverse ? -distance : distance
      const mask = wipes[wipe]
      const from = { [axis]: offset, scale, opacity: animateOpacity ? initialOpacity : 1 }
      const to = { [axis]: 0, scale: 1, opacity: 1, duration, ease }

      if (blur > 0) {
        from.filter = `blur(${blur}px)`
        to.filter = 'blur(0px)'
      }
      if (rotate) {
        from.rotation = reverse ? -rotate : rotate
        to.rotation = 0
      }
      if (tilt) {
        const tiltAxis = horizontal ? 'rotationY' : 'rotationX'
        from[tiltAxis] = horizontal === reverse ? tilt : -tilt
        from.transformPerspective = 900
        to[tiltAxis] = 0
        to.transformPerspective = 900
      }
      if (mask) {
        gsap.set(targets, { maskImage: mask, webkitMaskImage: mask })
        from['--ac-wipe'] = 0
        to['--ac-wipe'] = 1
      }
      if (stagger > 0) to.stagger = { each: stagger, from: staggerFrom }

      const complete = context.add(null, () => {
        callbacks.current.onComplete?.()
        if (scrub) return

        if (once) {
          gsap.set(targets, { clearProps: mask ? 'filter,transform,maskImage,webkitMaskImage,--ac-wipe,opacity' : 'filter,transform,opacity' })
          if (disappearAfter > 0) {
            const out = {
              [axis]: -offset,
              scale: 0.8,
              opacity: animateOpacity ? initialOpacity : 0,
              delay: disappearAfter,
              duration: disappearDuration,
              ease: disappearEase,
              onComplete: () => callbacks.current.onDisappearanceComplete?.(),
            }
            if (blur > 0) out.filter = `blur(${blur}px)`
            if (to.stagger) out.stagger = to.stagger
            gsap.to(targets, out)
          }
        }
      })
      const timeline = gsap.timeline({ paused: true, onStart: () => callbacks.current.onStart?.(), onComplete: complete })
      timeline.fromTo(targets, from, { ...to, immediateRender: true }, scrub ? 0 : Math.max(delay, 0))

      if (trigger === 'mount') {
        timeline.play()
        return
      }

      const start = (1 - threshold) * 100
      ScrollTrigger.create(scrub ? {
        trigger: element, scroller, start: `top ${start}%`,
        end: `top ${Math.max(start - 45, 5)}%`,
        scrub: scrub === true ? true : Math.max(scrub, 0.01), animation: timeline,
      } : {
        trigger: element, scroller, start: `top ${start}%`, once,
        onEnter: () => timeline.play(),
        onLeaveBack: once ? undefined : () => timeline.reverse(),
      })
    })

    return () => media.revert()
  }, [container, distance, direction, reverse, duration, ease, initialOpacity, animateOpacity, scale, blur,
    rotate, tilt, wipe, threshold, delay, stagger, staggerFrom, trigger, once, scrub, disappearAfter,
    disappearDuration, disappearEase])

  return <Element ref={ref} {...props}>{children}</Element>
}
