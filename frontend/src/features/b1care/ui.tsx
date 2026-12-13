import type { ReactNode } from 'react'
import { CalendarX2, type LucideIcon } from 'lucide-react'
import { Glass, type GlassProps } from 'glisse'
import type { Status as StatusKind } from './data/api'
import { statusLabel } from './format'
import { useCareLanguage } from './i18n'

/** A card made of Glisse's liquid glass, the same one the B1Pay, B1Attend and B1Pass dashboards use. */
export function GlassCard({ className, ...props }: GlassProps) {
  const named = props['aria-labelledby'] || props['aria-label']
  return <Glass role={named ? 'region' : undefined} className={className} {...props} />
}

/** Status is always a word as well as a colour. */
export function Status({ status }: { status: StatusKind }) {
  const { tx } = useCareLanguage()
  return <span className={`bc-status is-${status}`}>{tx(...statusLabel[status])}</span>
}

export function Empty({ icon: Icon = CalendarX2, title, text, action }: { icon?: LucideIcon; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="bc-empty">
      <span aria-hidden="true"><Icon size={26} strokeWidth={1.5} /></span>
      <strong>{title}</strong>
      {text && <p>{text}</p>}
      {action}
    </div>
  )
}

/** Placeholder while data loads: grey bars where the content will be. `text` is only read aloud. */
export function Working({ text, lines = 3 }: { text: string; lines?: number }) {
  return (
    <div className="bc-skel" role="status" aria-busy="true" aria-label={text}>
      {Array.from({ length: lines }, (_, index) => <i key={index} style={{ width: `${94 - index * 16}%` }} />)}
    </div>
  )
}

export const fine = 'Fictional demo clinic. Not medical advice.'
