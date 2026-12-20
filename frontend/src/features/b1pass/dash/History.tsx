import { eventOf, usePassState } from '../data/store'
import { money, reasonLabel, useCatalog, useWhen } from '../format'
import { useB1passLanguage } from '../i18n'
import { Empty, GlassCard, Skeleton } from '../ui'
import { useMine } from './data'

type Item = { id: string; at: number; title: string; sub: string; tag: string; tone: 'active' | 'cancelled' | 'upcoming' }

/** Purchases and gate entries of this account, newest first. */
export function History() {
  const { tx } = useB1passLanguage()
  const when = useWhen()
  const cat = useCatalog()
  const mine = useMine()
  const state = usePassState()
  const loading = !state.ready
  const items: Item[] = [
    ...mine.passes.map(pass => ({ id: `buy-${pass.id}`, at: pass.boughtAt, title: eventOf(state, pass.eventId)?.title ?? '', sub: `${tx('Purchase', 'Худалдан авалт')} · ${money(pass.paid)} · ${pass.ref}`, tag: tx('Paid', 'Төлсөн'), tone: 'upcoming' as const })),
    ...mine.activity.map(entry => ({
      id: entry.id, at: entry.at, title: eventOf(state, entry.eventId)?.title ?? '',
      sub: entry.decision === 'granted' ? tx('Gate entry', 'Хаалгаар нэвтэрсэн') : tx(...reasonLabel[entry.reason ?? 'no_pass']),
      tag: entry.decision === 'granted' ? tx('Entered', 'Нэвтэрсэн') : tx('Denied', 'Татгалзсан'), tone: entry.decision === 'granted' ? 'active' as const : 'cancelled' as const,
    })),
  ].sort((a, b) => b.at - a.at)
  return (
    <div className="pw-stack">
      <div className="pw-head"><h1>{tx('History', 'Түүх')}</h1><p>{tx('Purchases and gate entries on your account.', 'Таны худалдан авалт, хаалгаар нэвтэрсэн түүх.')}</p></div>
      <GlassCard className="pw-card" aria-label={tx('History', 'Түүх')}>
        {loading && <Skeleton lines={4} />}
        {!items.length && !loading && <Empty title={tx('Nothing yet', 'Одоогоор хоосон')} />}
        <ul className="bp-list">{items.map(item => (
          <li key={item.id} className="bp-row"><span className="bp-row-main"><strong>{cat(item.title)}</strong><small>{item.sub} · {when.both(item.at)}</small></span><span className={`bp-status is-${item.tone}`}>{item.tag}</span></li>
        ))}</ul>
      </GlassCard>
    </div>
  )
}
