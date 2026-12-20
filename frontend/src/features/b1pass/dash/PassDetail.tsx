import { ArrowLeft, ScanFace, Hand } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { eventOf, passStatus, typeOf, usePassState } from '../data/store'
import { levelLabel, money, useCatalog, useWhen } from '../format'
import { useB1passLanguage } from '../i18n'
import { Cover, Empty, GlassCard, PageSkeleton, Status } from '../ui'
import { eventCategory, eventOrg } from '../labels'
import { usePassContext } from './data'

export function PassDetail() {
  const { tx } = useB1passLanguage()
  const when = useWhen()
  const cat = useCatalog()
  const { id } = useParams()
  const { person } = usePassContext()
  const state = usePassState()
  const pass = state.passes.find(item => item.id === id && item.email === person.email.toLowerCase())
  const event = pass && eventOf(state, pass.eventId)
  const type = typeOf(event, pass?.typeId ?? '')
  if (!state.ready) return <PageSkeleton cards={2} />
  if (!pass || !event || !type) return <Empty title={tx('Pass not found', 'Пасс олдсонгүй')} action={<Link className="bp-btn" to="/b1pass/passes">{tx('My passes', 'Миний пасс')}</Link>} />
  const status = passStatus(pass)
  const entries = state.entries.filter(entry => entry.passId === pass.id)
  const membership = event.kind === 'membership'
  return (
    <div className="pw-stack bp-narrow">
      <Link to="/b1pass/passes" className="pw-back"><ArrowLeft size={16} aria-hidden="true" />{tx('My passes', 'Миний пасс')}</Link>
      <GlassCard className="bp-ticket">
        <Cover category={event.category} image={event.image} className="is-large" />
        <div className="bp-ticket-head"><div><small>{eventCategory(event, tx)} · {eventOrg(event)}</small><h1>{cat(event.title)}</h1></div><Status status={status} /></div>
        <dl className="bp-facts is-wide">
          <div><dt>{tx('Pass type', 'Пасс')}</dt><dd>{cat(type.name)} · {tx(...levelLabel[type.level])}</dd></div>
          <div><dt>{membership ? tx('Valid from', 'Эхлэх') : tx('Date and time', 'Огноо, цаг')}</dt><dd>{membership ? when.date(pass.validFrom) : when.span(event.startsAt, event.endsAt)}</dd></div>
          <div><dt>{tx('Valid until', 'Дуусах')}</dt><dd>{when.both(pass.validUntil)}</dd></div>
          <div><dt>{tx('Location', 'Байршил')}</dt><dd>{event.venue}</dd></div>
          <div><dt>{membership ? tx('Area', 'Бүс') : tx('Seat / zone', 'Суудал / бүс')}</dt><dd>{pass.seat}</dd></div>
          <div><dt>{tx('Paid', 'Төлсөн')}</dt><dd>{money(pass.paid)} · {pass.ref}</dd></div>
        </dl>
        <p className="bp-entry-on"><Hand size={16} aria-hidden="true" /><ScanFace size={16} aria-hidden="true" />
          {tx('Biometric entry is on. At the gate show your palm, then look at the camera. No QR code needed.', 'Биометрээр нэвтрэх идэвхтэй. Хаалган дээр алгаа, дараа нь нүүрээ харуулна.')}</p>
      </GlassCard>
      <GlassCard className="pw-card" aria-labelledby="uses-title">
        <div className="pw-card-head"><h2 id="uses-title">{tx('Entries with this pass', 'Энэ пассаар нэвтэрсэн')}</h2></div>
        {!entries.length && <p className="pw-empty">{tx('Not used yet.', 'Хараахан ашиглаагүй.')}</p>}
        <ul className="bp-list">{entries.map(entry => (
          <li key={entry.id} className="bp-row"><span className="bp-row-main"><strong>{when.both(entry.at)}</strong></span>
            <span className={`bp-status is-${entry.decision === 'granted' ? 'active' : 'cancelled'}`}>{entry.decision === 'granted' ? tx('Entered', 'Нэвтэрсэн') : tx('Denied', 'Татгалзсан')}</span></li>
        ))}</ul>
      </GlassCard>
    </div>
  )
}
