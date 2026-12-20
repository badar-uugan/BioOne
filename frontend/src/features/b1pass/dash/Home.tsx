import { ArrowRight, History, ScanFace, Store, Ticket } from 'lucide-react'
import { Link } from 'react-router-dom'
import { eventOf, leftOf, usePassState } from '../data/store'
import { usePassWallet } from '../data/wallet'
import { money, useCatalog, useWhen } from '../format'
import { useB1passLanguage } from '../i18n'
import { Cover, Empty, GlassCard, PageSkeleton, PassCard } from '../ui'
import { eventCategory, eventOrg } from '../labels'
import { useMine, usePassContext } from './data'

const BASE = '/b1pass'

export function Home() {
  const { tx } = useB1passLanguage()
  const when = useWhen()
  const cat = useCatalog()
  const { person } = usePassContext()
  const mine = useMine()
  const state = usePassState()
  const wallet = usePassWallet(true)
  const owned = new Set(mine.passes.map(pass => pass.eventId))
  const discover = state.events.filter(event => !owned.has(event.id)).slice(0, 3)
  const shown = [...mine.active, ...mine.upcoming]
  if (!state.ready) return <PageSkeleton />
  const quick = [
    { to: `${BASE}/marketplace`, en: 'Buy a pass', mn: 'Пасс авах', icon: Store },
    { to: `${BASE}/passes`, en: 'My passes', mn: 'Миний пасс', icon: Ticket },
    { to: `${BASE}/history`, en: 'History', mn: 'Түүх', icon: History },
    { to: '/b1pay/dashboard', en: 'B1Pay wallet', mn: 'B1Pay хэтэвч', icon: ScanFace },
  ]
  return (
    <div className="bp-home">
      <section className="bp-hello" aria-label={tx('Welcome', 'Тавтай морил')}>
        <div>
          <p>{tx('Good day', 'Сайн байна уу')}</p>
          <h1>{person.name}</h1>
        </div>
        <GlassCard className="bp-wallet-chip"><span>{tx('B1Pay balance', 'B1Pay үлдэгдэл')}</span><strong>{wallet.status === 'ready' ? money(wallet.balance) : '–'}</strong></GlassCard>
      </section>

      <nav className="bp-quick" aria-label={tx('Quick actions', 'Түргэн үйлдэл')}>
        {quick.map(({ to, en, mn, icon: Icon }, index) => (
          <Link key={to} to={to} className={index === 0 ? 'is-primary' : undefined}>
            <GlassCard className="pw-qi" interactive><Icon size={22} strokeWidth={1.6} aria-hidden="true" /></GlassCard>{tx(en, mn)}
          </Link>
        ))}
      </nav>

      <section className="bp-block" aria-labelledby="active-title">
        <div className="pw-card-head"><h2 id="active-title">{tx('Active passes', 'Идэвхтэй пасс')}</h2><Link to={`${BASE}/passes`}>{tx('View all', 'Бүгдийг харах')}</Link></div>
        {!shown.length
          ? <Empty title={tx('No active passes yet', 'Идэвхтэй пасс алга')} text={tx('Buy a ticket or a membership and it appears here, ready for the gate.', 'Тасалбар эсвэл гишүүнчлэл авахад энд гарч ирнэ.')}
              action={<Link className="bp-btn" to={`${BASE}/marketplace`}>{tx('Browse events', 'Арга хэмжээ үзэх')} <ArrowRight size={16} aria-hidden="true" /></Link>} />
          : <ul className="bp-rail">{shown.map(pass => <li key={pass.id}><PassCard pass={pass} /></li>)}</ul>}
      </section>

      <div className="bp-two">
        <GlassCard className="pw-card" aria-labelledby="up-title">
          <div className="pw-card-head"><h2 id="up-title">{tx('Upcoming events', 'Удахгүй болох')}</h2></div>
          {!mine.upcoming.length && <p className="pw-empty">{tx('No upcoming events.', 'Удахгүй болох арга хэмжээ алга.')}</p>}
          <ul className="bp-list">
            {mine.upcoming.map(pass => {
              const event = eventOf(state, pass.eventId)
              return event && (
                <li key={pass.id}><Link to={`${BASE}/passes/${pass.id}`} className="bp-row">
                  <span className="bp-row-main"><strong>{cat(event.title)}</strong><small>{when.span(event.startsAt, event.endsAt)}</small></span><ArrowRight size={16} aria-hidden="true" />
                </Link></li>
              )
            })}
          </ul>
        </GlassCard>
        <GlassCard className="pw-card" aria-labelledby="mem-title">
          <div className="pw-card-head"><h2 id="mem-title">{tx('Memberships', 'Гишүүнчлэл')}</h2></div>
          {!mine.memberships.length && <p className="pw-empty">{tx('No membership yet.', 'Гишүүнчлэл алга.')}</p>}
          <ul className="bp-list">
            {mine.memberships.map(pass => {
              const event = eventOf(state, pass.eventId)
              return event && (
                <li key={pass.id}><Link to={`${BASE}/passes/${pass.id}`} className="bp-row">
                  <span className="bp-row-main"><strong>{cat(event.title)}</strong><small>{tx('Valid until', 'Хүчинтэй')} {when.date(pass.validUntil)}</small></span><ArrowRight size={16} aria-hidden="true" />
                </Link></li>
              )
            })}
          </ul>
        </GlassCard>
      </div>

      <GlassCard className="pw-card" aria-labelledby="recent-title">
        <div className="pw-card-head"><h2 id="recent-title">{tx('Recent activity', 'Сүүлийн үйлдэл')}</h2><Link to={`${BASE}/history`}>{tx('View history', 'Түүх')}</Link></div>
        {!mine.activity.length && <p className="pw-empty">{tx('Entries at the gate appear here.', 'Хаалгаар нэвтэрсэн түүх энд гарна.')}</p>}
        <ul className="bp-list">
          {mine.activity.slice(0, 4).map(entry => (
            <li key={entry.id} className="bp-row">
              <span className="bp-row-main"><strong>{cat(eventOf(state, entry.eventId)?.title)}</strong><small>{when.both(entry.at)}</small></span>
              <span className={`bp-status is-${entry.decision === 'granted' ? 'active' : 'cancelled'}`}>{entry.decision === 'granted' ? tx('Entered', 'Нэвтэрсэн') : tx('Denied', 'Татгалзсан')}</span>
            </li>
          ))}
        </ul>
      </GlassCard>

      <section className="bp-block" aria-labelledby="disc-title">
        <div className="pw-card-head"><h2 id="disc-title">{tx('Discover events', 'Арга хэмжээ олох')}</h2><Link to={`${BASE}/marketplace`}>{tx('Marketplace', 'Зах зээл')}</Link></div>
        <ul className="bp-grid">
          {discover.map(event => (
            <li key={event.id}><Link to={`${BASE}/events/${event.id}`}>
              <GlassCard className="pw-card bp-event" interactive>
                <Cover category={event.category} image={event.image} />
                <small>{eventCategory(event, tx)} · {eventOrg(event)}</small>
                <strong>{cat(event.title)}</strong>
                <span className="bp-from">{tx('From', 'Эхлэх үнэ')} {money(Math.min(...event.types.map(type => type.price)))}</span>
                <small>{event.types.reduce((sum, type) => sum + leftOf(state, type), 0)} {tx('left', 'үлдсэн')}</small>
              </GlassCard>
            </Link></li>
          ))}
        </ul>
      </section>
    </div>
  )
}
