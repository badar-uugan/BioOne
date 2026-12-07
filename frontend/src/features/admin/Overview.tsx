import { useState } from 'react'
import { Activity as ActivityIcon, Hand, ScanFace, ShieldAlert, UserX, Users as UsersIcon } from 'lucide-react'
import { Chip } from '@/components/base/badges/chip'
import { Skeleton } from '@/components/base/skeleton/skeleton'
import { useFetch, type EventRow, type Overview as OverviewData, type SeriesDay } from './api'
import { EventLine } from './Activity'
import type { Go } from './AdminPage'
import { useAdminLanguage } from './i18n'

/** "+3" / "−12%" against the week before. Shown only when there is a real previous value to compare with. */
function delta(now: number, before: number, percent = false): { text: string; color: 'lime' | 'rose' | 'neutral' } | null {
  if (percent) {
    const diff = Math.round((now - before) * 100)
    return { text: `${diff > 0 ? '+' : diff < 0 ? '−' : '±'}${Math.abs(diff)} pt`, color: diff > 0 ? 'lime' : diff < 0 ? 'rose' : 'neutral' }
  }
  const diff = now - before
  return { text: `${diff > 0 ? '+' : diff < 0 ? '−' : '±'}${Math.abs(diff)}`, color: diff > 0 ? 'lime' : diff < 0 ? 'rose' : 'neutral' }
}

function StatCard({ icon: Icon, label, value, chip, foot, onClick }: {
  icon: typeof UsersIcon; label: string; value: string | number | undefined; chip?: ReturnType<typeof delta>; foot: string; onClick: () => void
}) {
  return (
    <button type="button" className="admin-stat-card" onClick={onClick}>
      <span className="admin-stat-top">{label}<span className="admin-stat-icon"><Icon size={16} aria-hidden="true" /></span></span>
      <span className="admin-stat-value">
        <Skeleton shape="text" isLoaded={value !== undefined} className="min-w-12"><strong>{value ?? '0'}</strong></Skeleton>
        {chip && <Chip color={chip.color} variant="caption">{chip.text}</Chip>}
      </span>
      <span className="admin-stat-foot">{foot}</span>
    </button>
  )
}

/** Stacked daily bars: passed and failed biometric checks. Hover or focus a day to read its numbers. */
function ActivityChart({ days }: { days: SeriesDay[] }) {
  const { t, language } = useAdminLanguage()
  const [active, setActive] = useState<number | null>(null)
  const width = 640, height = 190, top = 12, bottom = 22, gap = 6
  const max = Math.max(4, ...days.map(day => day.ok + day.failed))
  const step = width / days.length
  const barW = step - gap
  const y = (value: number) => top + (height - top - bottom) * (1 - value / max)
  const label = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(language === 'mn' ? 'mn-MN' : undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })
  const focus = active === null ? null : days[active]

  return (
    <div className="admin-chart" onMouseLeave={() => setActive(null)}>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={t('Biometric checks per day')}>
        {[0, .5, 1].map(f => <line key={f} className="grid-line" x1="0" x2={width} y1={y(max * f)} y2={y(max * f)} />)}
        {[0, Math.round(max / 2), max].map(v => <text key={v} x={width} y={y(v) - 3} textAnchor="end">{v}</text>)}
        <g className={active !== null ? 'is-dim' : ''}>
          {days.map((day, i) => {
            const x = i * step + gap / 2
            const okTop = y(day.ok)
            const failTop = y(day.ok + day.failed)
            return (
              <g key={day.day} style={active === i ? { opacity: 1 } : undefined} className={active === i ? 'is-on' : ''}>
                <rect className="bar-ok" x={x} y={okTop} width={barW} height={Math.max(0, y(0) - okTop)} rx="4" style={active === i ? { opacity: 1 } : undefined} />
                <rect className="bar-bad" x={x} y={failTop} width={barW} height={Math.max(0, okTop - failTop)} rx="4" style={active === i ? { opacity: 1 } : undefined} />
              </g>
            )
          })}
        </g>
        {days.map((day, i) => (i % 2 === (days.length - 1) % 2) && <text key={day.day} x={i * step + step / 2} y={height - 6} textAnchor="middle">{label(day.day)}</text>)}
        {days.map((day, i) => (
          <rect key={day.day} className="bar-hit" x={i * step} y="0" width={step} height={height - bottom} tabIndex={0}
            aria-label={`${label(day.day)}: ${day.ok} ${t('passed')}, ${day.failed} ${t('failed')}, ${day.signups} ${t('sign-ups')}`}
            onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)} />
        ))}
      </svg>
      {focus && active !== null && (
        <div className="admin-chart-tip" style={{ left: `${((active + .5) / days.length) * 100}%`, top: `${(y(focus.ok + focus.failed) / height) * 100}%` }}>
          <div>{label(focus.day)}</div>
          <div><b>{focus.ok}</b> {t('passed')} · <b>{focus.failed}</b> {t('failed')} · <b>{focus.signups}</b> {t('sign-ups')}</div>
        </div>
      )}
    </div>
  )
}

export function Overview({ go }: { go: Go }) {
  const { t, reason } = useAdminLanguage()
  const { data, error } = useFetch<OverviewData>('/overview')
  const series = useFetch<SeriesDay[]>('/series?days=14')
  const events = useFetch<EventRow[]>('/events?limit=8')
  const rate = (ok: number, all: number) => (all ? ok / all : 0)
  const passNow = data ? rate(data.checks_ok_7d, data.checks_7d) : 0
  const passBefore = data ? rate(data.checks_ok_prev_7d, data.checks_prev_7d) : 0

  return (
    <>
      {error && <p role="alert" className="admin-error">{reason(error)}</p>}
      <div className="admin-stats-row">
        <StatCard icon={UsersIcon} label={t('Accounts')} value={data?.users} chip={data?.users_7d !== undefined ? delta(data.users_7d, data.users_prev_7d) : null}
          foot={t('New this week vs last week')} onClick={() => go('users')} />
        <StatCard icon={Hand} label={t('Palm enrolled')} value={data?.palm} foot={data ? `${data.users ? Math.round((data.palm / data.users) * 100) : 0}% ${t('of accounts')}` : '…'} onClick={() => go('users')} />
        <StatCard icon={ScanFace} label={t('Face enrolled')} value={data?.face} foot={data ? `${data.users ? Math.round((data.face / data.users) * 100) : 0}% ${t('of accounts')}` : '…'} onClick={() => go('users')} />
        <StatCard icon={ActivityIcon} label={t('Check pass rate, 7 days')} value={data ? (data.checks_7d ? `${Math.round(passNow * 100)}%` : '—') : error ? '—' : undefined}
          chip={data && data.checks_7d && data.checks_prev_7d ? delta(passNow, passBefore, true) : null}
          foot={data?.checks_7d !== undefined ? `${data.checks_ok_7d} / ${data.checks_7d} ${t('checks')}` : '—'} onClick={() => go('recognition')} />
      </div>

      <div className="admin-overview-grid">
        <section className="admin-block">
          <div className="admin-block-head">
            <h2>{t('Biometric checks per day')}</h2>
            <div className="admin-legend"><span><i />{t('passed')}</span><span><i className="is-bad" />{t('failed')}</span></div>
          </div>
          {series.data
            ? <ActivityChart days={series.data} />
            : series.error
              ? <p className="admin-muted admin-chart-empty">{t('Chart unavailable: the server does not have this report yet.')}</p>
              : <Skeleton className="h-[190px] w-full" />}
        </section>
        <section className="admin-block">
          <div className="admin-block-head">
            <h2>{t('Needs attention')}</h2>
          </div>
          <div className="admin-stats">
            <button type="button" className="admin-stat-card" onClick={() => go('activity', 'failure')}>
              <span className="admin-stat-top">{t('Failed checks, 24 h')}<span className="admin-stat-icon"><ShieldAlert size={16} aria-hidden="true" /></span></span>
              <Skeleton shape="text" isLoaded={!!data} className="w-12"><strong className="admin-stat-value" style={{ fontSize: '1.6rem' }}>{data?.failures_24h ?? 0}</strong></Skeleton>
            </button>
            <button type="button" className="admin-stat-card" onClick={() => go('users', 'suspended')}>
              <span className="admin-stat-top">{t('Suspended')}<span className="admin-stat-icon"><UserX size={16} aria-hidden="true" /></span></span>
              <Skeleton shape="text" isLoaded={!!data} className="w-12"><strong className="admin-stat-value" style={{ fontSize: '1.6rem' }}>{data?.suspended ?? 0}</strong></Skeleton>
            </button>
          </div>
          <div className="admin-block-head"><h2>{t('Latest activity')}</h2></div>
          {events.data
            ? <ul className="admin-feed">{events.data.slice(0, 6).map(item => <EventLine key={item.id} item={item} />)}</ul>
            : <div className="grid gap-3">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} shape="text" className="h-4 w-full" />)}</div>}
        </section>
      </div>
    </>
  )
}
