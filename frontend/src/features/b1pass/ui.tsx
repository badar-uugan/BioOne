import type { ReactNode } from 'react'
import { Dumbbell, Film, Gamepad2, Library, Music, TicketCheck, ScanFace, Trophy } from 'lucide-react'
import { Glass, type GlassProps } from 'glisse'
import { Link } from 'react-router-dom'
import { eventOf, passStatus, typeOf, type Category, type Pass, type PassStatus } from './data/store'
import { usePassState } from './data/store'
import { statusLabel, useCatalog, useWhen } from './format'
import { eventOrg } from './labels'
import { useB1passLanguage } from './i18n'

/** A card made of Glisse's liquid glass, the same one the B1Pay and B1Attend dashboards use. */
export function GlassCard({ className, ...props }: GlassProps) {
  const named = props['aria-labelledby'] || props['aria-label']
  return <Glass role={named ? 'region' : undefined} className={className} {...props} />
}

const icons = { esports: Gamepad2, concert: Music, fitness: Dumbbell, sports: Trophy, cinema: Film, library: Library } as const

/** The event picture: the venue photo when there is one, else a flat tinted panel with the category icon. */
export function Cover({ category, image, className = '' }: { category: Category; image?: string; className?: string }) {
  const Icon = icons[category]
  if (image) return <span className={`bp-cover has-image ${className}`} aria-hidden="true"><img src={image} alt="" loading="lazy" /></span>
  return <span className={`bp-cover is-${category} ${className}`} aria-hidden="true"><Icon size={34} strokeWidth={1.4} /></span>
}

export function Status({ status }: { status: PassStatus }) {
  const { tx } = useB1passLanguage()
  const [en, mn] = statusLabel[status]
  return <span className={`bp-status is-${status}`}>{tx(en, mn)}</span>
}

export function Skeleton({ lines = 3 }: { lines?: number }) {
  return <div className="bp-skel" aria-hidden="true">{Array.from({ length: lines }, (_, index) => <i key={index} className="pw-skel" style={{ width: `${92 - index * 16}%` }} />)}</div>
}

/** Whole-page placeholder while the catalogue and passes load, so an empty state never flashes before the data arrives. */
export function PageSkeleton({ cards = 3 }: { cards?: number }) {
  return (
    <div className="bp-skel-page" role="status" aria-busy="true" aria-label="Loading">
      <i className="pw-skel bp-skel-title" />
      <div className="bp-skel-grid">{Array.from({ length: cards }, (_, index) => <GlassCard key={index} className="bp-skel-card"><Skeleton lines={4} /></GlassCard>)}</div>
    </div>
  )
}

export function Empty({ icon: Icon = TicketCheck, title, text, action }: { icon?: typeof TicketCheck; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="bp-empty">
      <span aria-hidden="true"><Icon size={26} strokeWidth={1.5} /></span>
      <strong>{title}</strong>
      {text && <p>{text}</p>}
      {action}
    </div>
  )
}

/** One wallet pass: cover, event, pass type, when and where, seat or zone, validity and whether palm / face entry is on. */
export function PassCard({ pass, compact = false }: { pass: Pass; compact?: boolean }) {
  const { tx } = useB1passLanguage()
  const when = useWhen()
  const cat = useCatalog()
  const state = usePassState()
  const event = eventOf(state, pass.eventId)
  const type = typeOf(event, pass.typeId)
  if (!event || !type) return null
  const status = passStatus(pass)
  const membership = event.kind === 'membership'
  return (
    <Link to={`/b1pass/passes/${pass.id}`} className={`bp-pass-link is-${status}`}>
      <GlassCard className={`bp-pass${compact ? ' is-compact' : ''}`} interactive>
        <Cover category={event.category} image={event.image} />
        <span className="bp-pass-body">
          <span className="bp-pass-top"><small>{cat(type.name)}</small><Status status={status} /></span>
          <strong>{cat(event.title)}</strong>
          <small>{eventOrg(event)}</small>
          {!compact && (
            <dl className="bp-facts">
              <div><dt>{membership ? tx('Valid until', 'Хүчинтэй') : tx('When', 'Хэзээ')}</dt><dd>{membership ? when.date(pass.validUntil) : when.span(event.startsAt, event.endsAt)}</dd></div>
              <div><dt>{tx('Where', 'Хаана')}</dt><dd>{event.venue}</dd></div>
              <div><dt>{membership ? tx('Area', 'Бүс') : tx('Seat / zone', 'Суудал / бүс')}</dt><dd>{pass.seat}</dd></div>
            </dl>
          )}
          <span className="bp-bio"><ScanFace size={14} aria-hidden="true" />{tx('Biometric entry on', 'Биометрээр нэвтрэх идэвхтэй')}</span>
        </span>
      </GlassCard>
    </Link>
  )
}
