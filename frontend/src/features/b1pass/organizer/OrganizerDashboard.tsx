import { useState } from 'react'
import { ScanLine } from 'lucide-react'
import { Link } from 'react-router-dom'
import { eventOf, leftOf, orgStats, passStatus, soldOf, typeOf, useOrganizerState, type Org } from '../data/store'
import { levelLabel, money, reasonLabel, useCatalog, useWhen } from '../format'
import { useB1passLanguage } from '../i18n'
import { Empty, GlassCard, PageSkeleton, Status } from '../ui'

export function OrganizerDashboard({ org }: { org: Org }) {
  const { tx } = useB1passLanguage()
  const when = useWhen()
  const cat = useCatalog()
  const state = useOrganizerState(org.id)
  const stats = orgStats(state, org.id)
  const events = state.events.filter(event => event.orgId === org.id)
  const [open, setOpen] = useState<string | null>(events[0]?.id ?? null)
  const current = events.find(event => event.id === open) ?? events[0]
  const attendees = current ? state.passes.filter(pass => pass.eventId === current.id) : []
  const tiles: [string, string, string | number][] = [
    ['Total events', 'Нийт арга хэмжээ', stats.events], ['Passes issued', 'Олгосон пасс', stats.issued], ['Tickets sold', 'Зарагдсан тасалбар', stats.sold], ['Revenue', 'Орлого', money(stats.revenue)],
    ['Checked in', 'Нэвтэрсэн', stats.checkedIn], ['Remaining', 'Үлдсэн', stats.remaining], ['Active memberships', 'Идэвхтэй гишүүнчлэл', stats.memberships],
    ['Entry success rate', 'Нэвтрэлтийн амжилт', stats.successRate === null ? '–' : `${stats.successRate}%`],
  ]
  if (!state.ready) return <PageSkeleton cards={3} />
  return (
    <div className="pw-stack">
      <div className="bp-t-intro"><p className="bp-kicker">{tx('Demo organizer', 'Demo байгууллага')}</p><h1>{org.name}</h1></div>
      {state.signedOut && (
        <p className="pw-error" role="alert">{tx('Sign in with a BioOne account to see who bought a pass and the gate log.', 'Хэн пасс авсан, хаалганы бүртгэлийг харахын тулд BioOne бүртгэлээрээ нэвтэрнэ үү.')} <Link to="/login?next=/b1pass/demo-organizer">{tx('Sign in', 'Нэвтрэх')}</Link></p>
      )}
      <div className="bp-stats">
        {tiles.map(([en, mn, value]) => <GlassCard key={en} className="pw-card bp-stat"><span>{tx(en, mn)}</span><strong>{value}</strong></GlassCard>)}
      </div>

      <GlassCard className="pw-card" aria-labelledby="ev-title">
        <div className="pw-card-head"><h2 id="ev-title">{tx('Events', 'Арга хэмжээ')}</h2></div>
        <ul className="bp-list">
          {events.map(event => (
            <li key={event.id} className="bp-row">
              <button type="button" className="bp-row-main bp-linklike" aria-pressed={current?.id === event.id} onClick={() => setOpen(event.id)}>
                <strong>{cat(event.title)}</strong><small>{event.kind === 'membership' ? tx('Membership', 'Гишүүнчлэл') : when.span(event.startsAt, event.endsAt)} · {event.types.reduce((n, type) => n + soldOf(state, type.id), 0)} {tx('sold', 'зарагдсан')}</small>
              </button>
              <Link className="bp-btn is-small is-ghost" to={`/b1pass/demo-gate?event=${event.id}`}><ScanLine size={14} aria-hidden="true" />{tx('Open gate', 'Хаалга')}</Link>
            </li>
          ))}
        </ul>
      </GlassCard>

      {current && (
        <GlassCard className="pw-card" aria-labelledby="att-title">
          <div className="pw-card-head"><h2 id="att-title">{tx('Attendees', 'Оролцогчид')} · {cat(current.title)}</h2></div>
          {!attendees.length && <Empty title={tx('No passes sold yet', 'Пасс зарагдаагүй')} />}
          <div className="bp-table-wrap"><table className="bp-table">
            <thead><tr><th>{tx('Holder', 'Эзэмшигч')}</th><th>{tx('Pass', 'Пасс')}</th><th>{tx('Status', 'Төлөв')}</th><th>{tx('Left', 'Үлдсэн')}</th></tr></thead>
            <tbody>{attendees.slice(0, 40).map(pass => {
              const type = typeOf(current, pass.typeId)
              return (
                <tr key={pass.id}><td>{pass.holder}</td><td>{type?.name}</td><td><Status status={passStatus(pass)} /></td><td>{type ? leftOf(state, type) : ''}</td></tr>
              )
            })}</tbody>
          </table></div>
        </GlassCard>
      )}

      <GlassCard className="pw-card" aria-labelledby="log-title">
        <div className="pw-card-head"><h2 id="log-title">{tx('Entry logs', 'Нэвтрэлтийн бүртгэл')}</h2></div>
        {!stats.entries.length && <Empty title={tx('No entries yet', 'Нэвтрэлт алга')} text={tx('Open the demo gate and scan a pass.', 'Demo хаалгыг нээгээд пасс уншуулна уу.')} />}
        <ul className="bp-list">
          {stats.entries.slice(0, 12).map(entry => (
            <li key={entry.id} className="bp-row">
              <span className="bp-row-main"><strong>{entry.holder ?? tx('Unknown', 'Танигдаагүй')}</strong>
                <small>{cat(eventOf(state, entry.eventId)?.title)} · {tx(...levelLabel[entry.gate])} · {when.both(entry.at)} · {entry.latency} ms</small></span>
              <span className={`bp-status is-${entry.decision === 'granted' ? 'active' : 'cancelled'}`}>{entry.decision === 'granted' ? tx('Granted', 'Зөвшөөрсөн') : tx(...reasonLabel[entry.reason ?? 'no_pass'])}</span>
            </li>
          ))}
        </ul>
        <p className="pw-fine">{tx('Entry logs hold no photo and no biometric data.', 'Бүртгэлд зураг, биометрийн мэдээлэл хадгалагдахгүй.')}</p>
      </GlassCard>
    </div>
  )
}
