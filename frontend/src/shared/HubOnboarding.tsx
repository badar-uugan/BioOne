import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useLocation } from 'react-router-dom'
import { Button, Glass } from 'glisse'
import { useLanguage } from '../app/language'

// Only right after registration (Register passes `hubOnboarding` in the router state); the done key stops it on reload or Back.
const doneKey = (userId: string) => `bioone.hub-onboarding.v1.${userId}`
const isDone = (userId: string) => { try { return localStorage.getItem(doneKey(userId)) === '1' } catch { return true } }
const markDone = (userId: string) => { try { localStorage.setItem(doneKey(userId), '1') } catch { /* private mode: it may show again */ } }

/**
 * The home page right after registration: dims the page around the Hub button and explains it once.
 * "Open Hub" folds the card back into the button and opens the existing Hub; Skip, Escape or a press elsewhere close it.
 */
export function HubOnboarding({ userId, target, isPhone, onOpenHub }: {
  userId: string | null; target: RefObject<HTMLButtonElement | null>; isPhone: boolean; onOpenHub: () => void
}) {
  const { t } = useLanguage()
  const { pathname, state } = useLocation()
  const fromRegistration = Boolean((state as { hubOnboarding?: boolean } | null)?.hubOnboarding)
  const reduce = useReducedMotion()
  const [open, setOpen] = useState(false)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const openHubAfter = useRef(false)
  const card = useRef<HTMLDivElement>(null)
  const primary = useRef<HTMLButtonElement>(null)

  // Waits for the page (and the navbar's own entrance) to settle before asking for attention.
  useEffect(() => {
    if (!userId || pathname !== '/' || !fromRegistration || isDone(userId)) return
    const timer = window.setTimeout(() => setOpen(true), 900)
    return () => window.clearTimeout(timer)
  }, [userId, pathname, fromRegistration])

  useLayoutEffect(() => {
    if (!open) return
    const measure = () => { const r = target.current?.getBoundingClientRect(); if (r && r.width) setRect(r); else finish(false) }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [open, isPhone]) // eslint-disable-line react-hooks/exhaustive-deps -- finish only reads refs and setters

  function finish(openHub: boolean) {
    if (userId) markDone(userId)
    openHubAfter.current = openHub
    setOpen(false)
    if (!openHub) target.current?.focus({ preventScroll: true })
  }

  useEffect(() => {
    if (!open || !rect) return
    primary.current?.focus({ preventScroll: true })
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); finish(false) }
      // Two buttons: keep Tab between them while the card is up.
      if (event.key === 'Tab' && card.current) {
        const buttons = [...card.current.querySelectorAll<HTMLButtonElement>('button')]
        const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
        event.preventDefault()
        buttons[(at + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus()
      }
    }
    // A press anywhere else (the Hub button included, which then opens the Hub itself) ends it.
    const onDown = (event: PointerEvent) => { if (!card.current?.contains(event.target as Node)) finish(false) }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown, true)
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onDown, true) }
  }, [open, rect]) // eslint-disable-line react-hooks/exhaustive-deps -- finish only reads refs and setters

  const pad = 6
  // Desktop: under the button, right edges aligned. Phone: the button is in the right-edge dock, so the card sits to its left.
  const place = rect && (isPhone
    ? { top: rect.top + rect.height / 2, right: window.innerWidth - rect.left + 14, y: '-50%', origin: 'right center' }
    : { top: rect.bottom + 16, right: Math.max(12, window.innerWidth - rect.right - 4), y: '0%', origin: 'top right' })

  return createPortal(
    <AnimatePresence onExitComplete={() => { if (openHubAfter.current) { openHubAfter.current = false; onOpenHub() } }}>
      {open && rect && place && (
        <motion.div key="hub-onb" className="hub-onb" data-theme="dark"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? 0.01 : 0.4, ease: [0.25, 0.1, 0.25, 1] }}>
          <div className="hub-onb-hole" aria-hidden="true"
            style={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }} />
          <motion.div ref={card} className="hub-onb-card" role="dialog" aria-modal="false" aria-labelledby="hub-onb-title" aria-describedby="hub-onb-text"
            style={{ top: place.top, right: place.right, transformOrigin: place.origin }}
            initial={reduce ? { opacity: 0, y: place.y } : { opacity: 0, scale: 0.9, y: place.y }}
            animate={{ opacity: 1, scale: 1, y: place.y }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6, y: place.y, transition: { duration: 0.22, ease: [0.4, 0, 1, 1] } }}
            transition={reduce ? { duration: 0.01 } : { type: 'spring', stiffness: 360, damping: 30, delay: 0.12 }}>
            <Glass className="hub-onb-glass">
              <strong id="hub-onb-title">{t('Your BioOne Hub')}</strong>
              <p id="hub-onb-text">{t('Use and manage all your services in one place.')}</p>
              <div className="hub-onb-actions">
                <Button onClick={() => finish(false)}>{t('Skip')}</Button>
                <Button ref={primary} variant="filled" tint="#3b6df0" onClick={() => finish(true)}>{t('Open Hub')}</Button>
              </div>
            </Glass>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
