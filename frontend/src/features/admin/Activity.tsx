import { useState } from 'react'
import { useFetch, type EventRow } from './api'
import { useAdminLanguage } from './i18n'
import { dateTime, eventDetail, eventName } from './format'

export function EventLine({ item }: { item: EventRow }) {
  const { t } = useAdminLanguage()
  return (
    <li>
      <span className={`admin-dot ${item.outcome === 'success' ? 'is-ok' : 'is-bad'}`} aria-label={t(item.outcome)} />
      <span className="admin-feed-main">{t(eventName(item.event))}<small>{eventDetail(item.detail)}</small></span>
      <time dateTime={item.at}>{dateTime(item.at)}</time>
    </li>
  )
}

export function Activity() {
  const { t, reason } = useAdminLanguage()
  const [failuresOnly, setFailuresOnly] = useState(false)
  const { data, error, loading } = useFetch<EventRow[]>(`/events?limit=150${failuresOnly ? '&outcome=failure' : ''}`)
  return (
    <section>
      <div className="admin-toolbar">
        <label className="admin-check"><input type="checkbox" checked={failuresOnly} onChange={event => setFailuresOnly(event.target.checked)} /><span>{t('Failures only')}</span></label>
      </div>
      {error && <p role="alert" className="admin-error">{reason(error)}</p>}
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead><tr><th>{t('Time')}</th><th>{t('User')}</th><th>{t('Event')}</th><th>{t('Result')}</th><th>{t('Detail')}</th></tr></thead>
          <tbody>
            {(data ?? []).map(row => (
              <tr key={row.id}>
                <td className="admin-num">{dateTime(row.at)}</td>
                <td>{row.username ? `@${row.username}` : '—'}</td>
                <td>{t(eventName(row.event))}</td>
                <td><span className={`admin-pill ${row.outcome === 'success' ? 'is-ok' : 'is-bad'}`}>{t(row.outcome)}</span></td>
                <td className="admin-muted">{eventDetail(row.detail)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {loading && <p className="admin-muted admin-pad">{t('Loading…')}</p>}
      </div>
    </section>
  )
}
