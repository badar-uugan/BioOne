import { useState } from 'react'
import { Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { leftOf, usePassState, type Category } from '../data/store'
import { money, useCatalog, useWhen } from '../format'
import { useB1passLanguage } from '../i18n'
import { Cover, Empty, GlassCard, PageSkeleton } from '../ui'
import { eventCategory, eventOrg } from '../labels'

const FILTERS: { id: Category | 'all'; en: string; mn: string }[] = [
  { id: 'all', en: 'All', mn: 'Бүгд' }, { id: 'esports', en: 'E-sports', mn: 'Э-спорт' }, { id: 'sports', en: 'Sports', mn: 'Спорт' }, { id: 'concert', en: 'Festival', mn: 'Наадам' }, { id: 'cinema', en: 'Cinema', mn: 'Кино' }, { id: 'fitness', en: 'Fitness', mn: 'Фитнесс' }, { id: 'library', en: 'Library', mn: 'Номын сан' },
]

export function Marketplace() {
  const { tx } = useB1passLanguage()
  const when = useWhen()
  const cat = useCatalog()
  const state = usePassState()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Category | 'all'>('all')
  if (!state.ready) return <PageSkeleton cards={6} />
  const found = state.events
    .filter(event => (filter === 'all' || event.category === filter) && `${cat(event.title)} ${eventOrg(event)}`.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => (a.kind === b.kind ? a.startsAt - b.startsAt : a.kind === 'event' ? -1 : 1))
  return (
    <div className="pw-stack">
      <div className="pw-head"><h1>{tx('Marketplace', 'Зах зээл')}</h1><p>{tx('Tickets and memberships you pay for with B1Pay and enter with your palm or face.', 'B1Pay-ээр төлж, алга эсвэл нүүрээрээ нэвтрэх тасалбар, гишүүнчлэл.')}</p></div>
      <div className="bp-tools">
        <label className="bp-search"><Search size={16} aria-hidden="true" /><span className="sr-only">{tx('Search events', 'Хайх')}</span>
          <input type="search" value={query} placeholder={tx('Search events', 'Арга хэмжээ хайх')} onChange={event => setQuery(event.target.value)} /></label>
        <div className="bp-chips" role="group" aria-label={tx('Category', 'Ангилал')}>
          {FILTERS.map(item => <button key={item.id} type="button" aria-pressed={filter === item.id} className="bp-chip" onClick={() => setFilter(item.id)}>{tx(item.en, item.mn)}</button>)}
        </div>
      </div>
      {!found.length && <Empty title={tx('Nothing found', 'Олдсонгүй')} text={tx('Try another word or category.', 'Өөр үг эсвэл ангилал сонгоно уу.')} />}
      <ul className="bp-grid">
        {found.map(event => {
          const left = event.types.reduce((sum, type) => sum + leftOf(state, type), 0)
          return (
            <li key={event.id}><Link to={`/b1pass/events/${event.id}`}>
              <GlassCard className="pw-card bp-event" interactive>
                <Cover category={event.category} image={event.image} />
                <small>{eventCategory(event, tx)} · {eventOrg(event)}</small>
                <strong>{cat(event.title)}</strong>
                <small>{event.kind === 'membership' ? tx('Membership', 'Гишүүнчлэл') : when.span(event.startsAt, event.endsAt)}</small>
                <span className="bp-from">{tx('From', 'Эхлэх үнэ')} {money(Math.min(...event.types.map(type => type.price)))}</span>
                <small>{left > 0 ? `${left} ${tx('available', 'үлдсэн')}` : tx('Sold out', 'Дууссан')}</small>
              </GlassCard>
            </Link></li>
          )
        })}
      </ul>
    </div>
  )
}
