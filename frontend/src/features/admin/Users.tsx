import { useState } from 'react'
import { Hand, ScanFace, Search } from 'lucide-react'
import { useFetch, type UserRow } from './api'
import { UserPanel } from './UserPanel'
import { useAdminLanguage } from './i18n'
import { dateTime } from './format'

export function Users() {
  const { t, reason } = useAdminLanguage()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const params = new URLSearchParams({ limit: '100' })
  if (query.trim()) params.set('q', query.trim())
  if (status) params.set('status', status)
  const { data, error, loading, reload } = useFetch<{ total: number; users: UserRow[] }>(`/users?${params}`)

  return (
    <div className={`admin-split ${selected ? 'has-panel' : ''}`}>
      <section className="admin-list">
        <div className="admin-toolbar">
          <label className="admin-search">
            <Search size={16} aria-hidden="true" />
            <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={t('Search name, username, email, phone or student ID')} aria-label={t('Search name, username, email, phone or student ID')} />
          </label>
          <select value={status} onChange={event => setStatus(event.target.value)} aria-label={t('Status')}>
            <option value="">{t('All statuses')}</option>
            <option value="active">{t('Active')}</option>
            <option value="pending">{t('Pending')}</option>
            <option value="suspended">{t('Suspended')}</option>
          </select>
        </div>
        {error && <p role="alert" className="admin-error">{reason(error)}</p>}
        <div className="admin-table-wrap">
          <table className="admin-table is-clickable">
            <thead><tr><th>{t('Name')}</th><th>{t('Services')}</th><th>{t('Palm')}</th><th>{t('Face')}</th><th>{t('Status')}</th><th>{t('Registered')}</th></tr></thead>
            <tbody>
              {(data?.users ?? []).map(user => (
                <tr key={user.id} className={selected === user.id ? 'is-selected' : ''}>
                  <td>
                    <button type="button" className="admin-row-btn" onClick={() => setSelected(user.id)} aria-pressed={selected === user.id}>
                      <strong>{user.full_name}</strong>
                      <small>@{user.username}{user.student_id ? ` · ${user.student_id}` : ''}{user.role === 'admin' ? ' · admin' : ''}</small>
                    </button>
                  </td>
                  <td>{user.services.length ? user.services.map(s => <span key={s} className="admin-chip">{s === 'b1pay' ? 'B1Pay' : 'B1Attend'}</span>) : '—'}</td>
                  <td><Hand size={16} className={user.palm_enrolled ? 'admin-yes' : 'admin-no'} aria-label={t(user.palm_enrolled ? 'Enrolled' : 'Not enrolled')} /></td>
                  <td><ScanFace size={16} className={user.face_enrolled ? 'admin-yes' : 'admin-no'} aria-label={t(user.face_enrolled ? 'Enrolled' : 'Not enrolled')} /></td>
                  <td><span className={`admin-pill ${user.status === 'active' ? 'is-ok' : user.status === 'suspended' ? 'is-bad' : ''}`}>{t(user.status === 'active' ? 'Active' : user.status === 'suspended' ? 'Suspended' : 'Pending')}</span></td>
                  <td className="admin-num">{dateTime(user.created_at, false)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {loading && <p className="admin-muted admin-pad">{t('Loading…')}</p>}
          {data && data.users.length === 0 && <p className="admin-muted admin-pad">{t('No accounts match.')}</p>}
        </div>
        {data && <p className="admin-hint">{t('Showing')} {data.users.length} {t('of')} {data.total}</p>}
      </section>
      {selected && <UserPanel key={selected} userId={selected} onClose={() => setSelected(null)} onChanged={reload} />}
    </div>
  )
}
