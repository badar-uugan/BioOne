import { useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Hand, ScanFace } from 'lucide-react'
import { Chip } from '@/components/base/badges/chip'
import { SearchField } from '@/components/base/search-field/search-field'
import { SegmentedControl, SegmentedControlItem } from '@/components/base/segmented-control/segmented-control'
import { Skeleton } from '@/components/base/skeleton/skeleton'
import { useFetch, type UserRow } from './api'
import { UserPanel } from './UserPanel'
import { useAdminLanguage } from './i18n'
import { dateTime, initials } from './format'

type SortKey = 'name' | 'created'
const statusColor = { active: 'lime', suspended: 'rose', pending: 'neutral' } as const

function SkeletonRows() {
  return <>{Array.from({ length: 6 }, (_, i) => (
    <tr key={i}>
      <td><span className="flex items-center gap-3"><Skeleton shape="circle" className="size-8" /><span className="grid gap-1.5"><Skeleton shape="text" className="h-3.5 w-32" /><Skeleton shape="text" className="h-3 w-20" /></span></span></td>
      <td><Skeleton shape="text" className="h-5 w-16" /></td>
      <td><Skeleton shape="circle" className="size-4" /></td>
      <td><Skeleton shape="circle" className="size-4" /></td>
      <td><Skeleton shape="text" className="h-5 w-16" /></td>
      <td><Skeleton shape="text" className="h-3.5 w-20" /></td>
    </tr>
  ))}</>
}

export function Users({ initialStatus = '' }: { initialStatus?: string }) {
  const { t, reason } = useAdminLanguage()
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [status, setStatus] = useState(initialStatus)
  const [selected, setSelected] = useState<string | null>(null)
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'created', desc: true })

  // Search as you type, without a request per keystroke.
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [query])

  // Esc closes the open account panel.
  useEffect(() => {
    if (!selected) return
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !document.querySelector('dialog[open]')) setSelected(null) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selected])

  const params = new URLSearchParams({ limit: '200' })
  if (debounced) params.set('q', debounced)
  if (status) params.set('status', status)
  const { data, error, loading, reload } = useFetch<{ total: number; users: UserRow[] }>(`/users?${params}`)

  const rows = useMemo(() => {
    const list = [...(data?.users ?? [])]
    list.sort((a, b) => sort.key === 'name' ? a.full_name.localeCompare(b.full_name) : a.created_at.localeCompare(b.created_at))
    return sort.desc ? list.reverse() : list
  }, [data, sort])

  const sortButton = (key: SortKey, label: string) => (
    <button type="button" className="admin-sort" onClick={() => setSort(s => ({ key, desc: s.key === key ? !s.desc : key === 'created' }))} aria-label={`${label}: ${t('sort')}`}>
      {label}{sort.key === key && (sort.desc ? <ArrowDown size={12} aria-hidden="true" /> : <ArrowUp size={12} aria-hidden="true" />)}
    </button>
  )

  return (
    <div className={`admin-split ${selected ? 'has-panel' : ''}`}>
      <section className="admin-list">
        <div className="admin-toolbar">
          <div className="admin-grow">
            <SearchField aria-label={t('Search name, username, email, phone or student ID')} placeholder={t('Search name, username, email, phone or student ID')}
              value={query} onChange={setQuery} isLoading={loading && !!debounced} shape="rounded" />
          </div>
          <div className="admin-seg"><SegmentedControl aria-label={t('Status')} selectedKeys={new Set([status || 'all'])}
            onSelectionChange={keys => { const next = [...keys][0]; setStatus(next === 'all' || next === undefined ? '' : String(next)) }}>
            <SegmentedControlItem id="all">{t('All')}</SegmentedControlItem>
            <SegmentedControlItem id="active">{t('Active')}</SegmentedControlItem>
            <SegmentedControlItem id="pending">{t('Pending')}</SegmentedControlItem>
            <SegmentedControlItem id="suspended">{t('Suspended')}</SegmentedControlItem>
          </SegmentedControl></div>
        </div>
        {error && <p role="alert" className="admin-error">{reason(error)}</p>}
        <div className="admin-table-wrap">
          <table className="admin-table is-clickable">
            <thead><tr><th>{sortButton('name', t('Name'))}</th><th className="admin-hide-sm">{t('Services')}</th><th className="admin-hide-sm">{t('Palm')}</th><th className="admin-hide-sm">{t('Face')}</th><th>{t('Status')}</th><th className="admin-hide-sm">{sortButton('created', t('Registered'))}</th></tr></thead>
            <tbody>
              {!data && loading ? <SkeletonRows /> : rows.map(user => (
                <tr key={user.id} className={selected === user.id ? 'is-selected' : ''} onClick={() => setSelected(user.id)}>
                  <td>
                    <button type="button" className="admin-row-btn" onClick={event => { event.stopPropagation(); setSelected(user.id) }} aria-pressed={selected === user.id}>
                      <span className="admin-avatar" aria-hidden="true">{initials(user.full_name)}</span>
                      <span><strong>{user.full_name}</strong><small>@{user.username}{user.student_id ? ` · ${user.student_id}` : ''}</small></span>
                      {user.role === 'admin' && <Chip color="purple" variant="caption">admin</Chip>}
                    </button>
                  </td>
                  <td className="admin-hide-sm">{user.services.length ? <span className="flex gap-1">{user.services.map(s => <Chip key={s} color={s === 'b1pay' ? 'blue' : 'cyan'} variant="caption">{s === 'b1pay' ? 'B1Pay' : 'B1Attend'}</Chip>)}</span> : <span className="admin-muted">—</span>}</td>
                  <td className="admin-hide-sm"><Hand size={16} className={user.palm_enrolled ? 'admin-yes' : 'admin-no'} aria-label={t(user.palm_enrolled ? 'Enrolled' : 'Not enrolled')} /></td>
                  <td className="admin-hide-sm"><ScanFace size={16} className={user.face_enrolled ? 'admin-yes' : 'admin-no'} aria-label={t(user.face_enrolled ? 'Enrolled' : 'Not enrolled')} /></td>
                  <td><Chip color={statusColor[user.status]} variant="caption">{t(user.status === 'active' ? 'Active' : user.status === 'suspended' ? 'Suspended' : 'Pending')}</Chip></td>
                  <td className="admin-num admin-muted admin-hide-sm">{dateTime(user.created_at, false)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {data && rows.length === 0 && <p className="admin-muted admin-pad">{t('No accounts match.')}</p>}
        </div>
        {data && <p className="admin-hint">{t('Showing')} {rows.length} {t('of')} {data.total}</p>}
      </section>
      {selected && <UserPanel key={selected} userId={selected} onClose={() => setSelected(null)} onChanged={reload} />}
    </div>
  )
}
