import { useState } from 'react'
import { Link } from 'react-router-dom'
import { passStatus, type PassStatus } from '../data/store'
import { statusLabel } from '../format'
import { useB1passLanguage } from '../i18n'
import { Empty, PageSkeleton, PassCard } from '../ui'
import { useMine } from './data'

const ORDER: (PassStatus | 'all')[] = ['all', 'active', 'upcoming', 'used', 'expired', 'cancelled']

export function Passes() {
  const { tx } = useB1passLanguage()
  const mine = useMine()
  const [filter, setFilter] = useState<PassStatus | 'all'>('all')
  const shown = mine.passes.filter(pass => filter === 'all' || passStatus(pass) === filter)
  if (!mine.state.ready) return <PageSkeleton />
  return (
    <div className="pw-stack">
      <div className="pw-head"><h1>{tx('My passes', 'Миний пасс')}</h1><p>{tx('Every ticket and membership you hold. Open one to see its details.', 'Таны бүх тасалбар, гишүүнчлэл.')}</p></div>
      <div className="bp-chips" role="group" aria-label={tx('Status', 'Төлөв')}>
        {ORDER.map(item => (
          <button key={item} type="button" className="bp-chip" aria-pressed={filter === item} onClick={() => setFilter(item)}>
            {item === 'all' ? tx('All', 'Бүгд') : tx(...statusLabel[item])}
          </button>
        ))}
      </div>
      {!shown.length && <Empty title={tx('No passes here', 'Пасс алга')} text={tx('Passes you buy appear here automatically.', 'Таны авсан пасс энд автоматаар нэмэгдэнэ.')}
        action={<Link className="bp-btn" to="/b1pass/marketplace">{tx('Browse events', 'Арга хэмжээ үзэх')}</Link>} />}
      <ul className="bp-passlist">{shown.map(pass => <li key={pass.id}><PassCard pass={pass} /></li>)}</ul>
    </div>
  )
}
