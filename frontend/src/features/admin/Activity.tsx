import { useMemo, useState } from 'react'
import { Chip } from '@/components/base/badges/chip'
import { SearchField } from '@/components/base/search-field/search-field'
import { SegmentedControl, SegmentedControlItem } from '@/components/base/segmented-control/segmented-control'
import { Skeleton } from '@/components/base/skeleton/skeleton'
import { useFetch, type EventRow } from './api'
import { useAdminLanguage } from './i18n'
import { dateTime, eventDetail, eventName } from './format'

export function EventLine({ item }: { item: EventRow }) {
  const { t } = useAdminLanguage()
  return (
    <li>
      <span className={`admin-dot ${item.outcome === 'success' ? 'is-ok' : 'is-bad'}`} aria-label={t(item.outcome)} />
      <span className="admin-feed-main">{t(eventName(item.event))}<small>{[item.username ? `@${item.username}` : '', eventDetail(item.detail)].filter(Boolean).join(' · ')}</small></span>
      <time dateTime={item.at}>{dateTime(item.at)}</time>
    </li>
  )
}

export function Activity({ initialFailures = false }: { initialFailures?: boolean }) {
  const { t, reason } = useAdminLanguage()
  const [outcome, setOutcome] = useState(initialFailures ? 'failure' : 'all')
  const [query, setQuery] = useState('')
  const { data, error, loading } = useFetch<EventRow[]>(`/events?limit=300${outcome !== 'all' ? `&outcome=${outcome}` : ''}`)

  // Filtering by person or event name happens here: the 300 latest rows are already in memory.
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return data ?? []
    return (data ?? []).filter(row => [row.username, row.full_name, row.event, t(eventName(row.event))].some(v => v?.toLowerCase().includes(q)))
  }, [data, query, t])

  return (
    <section>
      <div className="admin-toolbar">
        <div className="admin-grow">
          <SearchField aria-label={t('Filter by person or event')} placeholder={t('Filter by person or event')} value={query} onChange={setQuery} shape="rounded" />
        </div>
        <div className="admin-seg"><SegmentedControl aria-label={t('Result')} selectedKeys={new Set([outcome])} onSelectionChange={keys => setOutcome(String([...keys][0] ?? 'all'))}>
          <SegmentedControlItem id="all">{t('All')}</SegmentedControlItem>
          <SegmentedControlItem id="success">{t('success')}</SegmentedControlItem>
          <SegmentedControlItem id="failure">{t('failure')}</SegmentedControlItem>
        </SegmentedControl></div>
      </div>
      {error && <p role="alert" className="admin-error">{reason(error)}</p>}
      <div className="admin-table-wrap">
        <table className="admin-table admin-table-cards">
          <thead><tr><th>{t('Time')}</th><th>{t('User')}</th><th>{t('Event')}</th><th>{t('Result')}</th><th>{t('Detail')}</th></tr></thead>
          <tbody>
            {!data && loading
              ? Array.from({ length: 8 }, (_, i) => (
                  <tr key={i}>{[28, 20, 32, 16, 40].map((w, j) => <td key={j}><Skeleton shape="text" className="h-3.5" style={{ width: `${w * 4}px` }} /></td>)}</tr>
                ))
              : rows.map(row => (
                  <tr key={row.id}>
                    <td className="admin-num admin-muted admin-c-time">{dateTime(row.at)}</td>
                    <td className="admin-c-user">{row.username ? `@${row.username}` : <span className="admin-muted">—</span>}</td>
                    <td className="admin-c-event">{t(eventName(row.event))}</td>
                    <td className="admin-c-result"><Chip color={row.outcome === 'success' ? 'lime' : 'rose'} variant="caption">{t(row.outcome)}</Chip></td>
                    <td className="admin-muted admin-c-detail">{eventDetail(row.detail)}</td>
                  </tr>
                ))}
          </tbody>
        </table>
        {data && rows.length === 0 && <p className="admin-muted admin-pad">{t('No activity yet.')}</p>}
      </div>
    </section>
  )
}
