import { CheckCircle2, Clock, ShieldCheck, XCircle } from 'lucide-react'
import { Glass, type GlassProps } from 'glisse'
import type { DisplayStatus } from '../data/mock'
import type { CSSProperties } from 'react'
import { statusLabels } from '../format'
import { useB1attendLanguage as useLanguage } from '../i18n'

/** A card made of Glisse's liquid glass, the same one the B1Pay wallet uses. */
export function GlassCard({ className, ...props }: GlassProps) {
  const named = props['aria-labelledby'] || props['aria-label']
  return <Glass role={named ? 'region' : undefined} className={className} {...props} />
}

const statusIcons = { present: CheckCircle2, late: Clock, absent: XCircle, excused: ShieldCheck } as const

export function Status({ status }: { status: DisplayStatus }) {
  const { t } = useLanguage()
  const Icon = status === 'waiting' ? Clock : statusIcons[status]
  return <span className={`ba-status is-${status}`}><Icon size={14} aria-hidden="true" />{t(statusLabels[status])}</span>
}

/** Attendance ring: the share of held classes attended. */
export function Ring({ value, size = 132 }: { value: number | null; size?: number }) {
  const r = 52
  const c = 2 * Math.PI * r
  const pct = value ?? 0
  return (
    <svg className="ba-ring" width={size} height={size} viewBox="0 0 120 120" role="img" aria-label={value === null ? '–' : `${value}%`}>
      <circle cx="60" cy="60" r={r} className="ba-ring-track" />
      <circle cx="60" cy="60" r={r} className="ba-ring-fill" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} transform="rotate(-90 60 60)" />
      <text x="60" y="66" textAnchor="middle" className="ba-ring-text">{value === null ? '–' : `${value}%`}</text>
    </svg>
  )
}

export function Bar({ value }: { value: number | null }) {
  return <span className="ba-bar" aria-hidden="true"><i style={{ width: `${value ?? 0}%` }} data-low={value !== null && value < 80 ? '' : undefined} /></span>
}

const DAYS = { mn: ['Да', 'Мя', 'Лх', 'Пү', 'Ба', 'Бя', 'Ня'], en: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] }

/** One bar per day of this week. A day without a held class shows only a stub, never an invented number. */
export function WeekBars({ bars }: { bars: { index: number; today: boolean; rate: number | null }[] }) {
  const { language } = useLanguage()
  return (
    <ol className="ba-bars">
      {bars.map(day => (
        <li key={day.index} className={day.today ? 'is-today' : undefined} title={day.rate === null ? undefined : `${day.rate}%`}>
          <span className="ba-bar-col"><i className={day.rate === null ? 'is-none' : day.rate < 80 ? 'is-low' : undefined} style={{ '--h': `${day.rate ?? 0}%` } as CSSProperties} /></span>
          <small>{DAYS[language === 'mn' ? 'mn' : 'en'][day.index]}</small>
        </li>
      ))}
    </ol>
  )
}
