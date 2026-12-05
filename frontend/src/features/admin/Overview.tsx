import { useFetch, type EventRow, type Overview as OverviewData } from './api'
import { EventLine } from './Activity'
import { useAdminLanguage } from './i18n'

export function Overview() {
  const { t, reason } = useAdminLanguage()
  const { data, error } = useFetch<OverviewData>('/overview')
  const events = useFetch<EventRow[]>('/events?limit=8')
  const tiles: [string, number | undefined, boolean?][] = [
    ['Accounts', data?.users], ['Palm enrolled', data?.palm], ['Face enrolled', data?.face],
    ['B1Pay members', data?.pay], ['B1Attend members', data?.attend], ['Suspended', data?.suspended],
    ['Failed checks, 24 h', data?.failures_24h, true],
  ]
  return (
    <>
      {error && <p role="alert" className="admin-error">{reason(error)}</p>}
      <div className="admin-tiles">
        {tiles.map(([label, value, warn]) => (
          <div key={label} className={`admin-tile ${warn && value ? 'is-warn' : ''}`}>
            <span>{t(label)}</span>
            <strong>{value ?? '—'}</strong>
          </div>
        ))}
      </div>
      <section className="admin-block">
        <h2>{t('Latest activity')}</h2>
        <ul className="admin-feed">{(events.data ?? []).map(item => <EventLine key={item.id} item={item} />)}</ul>
      </section>
    </>
  )
}
