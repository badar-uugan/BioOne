import { useState, type FormEvent } from 'react'
import { Skeleton } from '@/components/base/skeleton/skeleton'
import { toast } from '@/components/base/toast/toast'
import { call, useFetch, type PalmScores, type Thresholds } from './api'
import { useAdminLanguage } from './i18n'

function ScoreStrip({ scores, threshold, preview }: { scores: PalmScores['scores']; threshold: number; preview?: number }) {
  const x = (value: number) => 20 + Math.max(0, Math.min(1, value)) * 560
  return (
    <svg viewBox="0 0 600 120" className="admin-strip" role="img" aria-label="Recent palm scores">
      <line x1="20" x2="580" y1="60" y2="60" className="admin-strip-axis" />
      {[0, 0.25, 0.5, 0.75, 1].map(tick => (
        <g key={tick}><line x1={x(tick)} x2={x(tick)} y1="56" y2="64" className="admin-strip-axis" /><text x={x(tick)} y="86" textAnchor="middle">{tick}</text></g>
      ))}
      {scores.map((item, index) => (
        <circle key={index} cx={x(item.score)} cy={item.outcome === 'success' ? 40 : 80 - 18} r="4" className={item.outcome === 'success' ? 'is-ok' : 'is-bad'} opacity="0.75" />
      ))}
      <line x1={x(threshold)} x2={x(threshold)} y1="14" y2="70" className="admin-strip-threshold" />
      {preview !== undefined && preview !== threshold && <line x1={x(preview)} x2={x(preview)} y1="14" y2="70" className="admin-strip-preview" />}
      <text x={x(threshold)} y="10" textAnchor="middle">{threshold.toFixed(3)}</text>
    </svg>
  )
}

export function Tuning() {
  const { t, reason } = useAdminLanguage()
  const scores = useFetch<PalmScores>('/palm-scores')
  const settings = useFetch<Thresholds>('/settings')
  const [saving, setSaving] = useState(false)
  const [draft, setDraft] = useState('')

  async function save(event: FormEvent<HTMLFormElement>, reset = false) {
    event.preventDefault()
    const form = new FormData(event.currentTarget.form ?? event.currentTarget)
    const read = (key: string) => {
      const value = String(form.get(key) ?? '').trim()
      return reset || value === '' ? null : Number(value)
    }
    setSaving(true)
    const result = await call('PUT', '/settings', { palm_verify_threshold: read('verify'), palm_identify_threshold: read('identify') })
    setSaving(false)
    if (result.ok) {
      toast(t(reset ? 'Thresholds reset to defaults' : 'Thresholds saved'), { status: 'success' })
      setDraft('')
      settings.reload()
    } else toast(t('Not saved'), { description: reason(result.code), status: 'error' })
  }

  const stats = (label: string, item: PalmScores['success'] | undefined, tone: string) => (
    <div className={`admin-stat ${tone}`}>
      <span>{t(label)}</span>
      <strong>{item?.n ?? 0}</strong>
      {item && item.n > 0 && <small>{item.min?.toFixed(3)} – {item.max?.toFixed(3)} · {t('median')} {item.median?.toFixed(3)}</small>}
    </div>
  )
  const current = settings.data?.effective.best_of_samples[0] ?? settings.data?.effective.mean[0] ?? 0.7
  const typed = Number(draft)
  const preview = draft !== '' && typed >= 0.4 && typed <= 0.95 ? typed : undefined
  // What the typed value would have done to the recorded attempts: a real count, not a prediction.
  const impact = preview === undefined || !scores.data ? null : {
    accepted: scores.data.scores.filter(s => s.score >= preview).length,
    total: scores.data.scores.length,
  }

  return (
    <div className="admin-grid-2">
      <section className="admin-block">
        <h2>{t('Palm threshold')}</h2>
        <div className="admin-stats">{stats('Matched', scores.data?.success, 'is-ok')}{stats('Rejected', scores.data?.failure, 'is-bad')}</div>
        {!scores.data
          ? <Skeleton className="h-[120px] w-full" />
          : scores.data.scores.length > 0
            ? <ScoreStrip scores={scores.data.scores} threshold={current} preview={preview} />
            : <p className="admin-muted">{t('No attempts recorded yet.')}</p>}
        {impact && <p className="admin-hint">{t('At this threshold')} {impact.accepted} / {impact.total} {t('recorded attempts would pass.')}</p>}
      </section>
      <section className="admin-block">
        <h2>{t('Threshold settings')}</h2>
        {!settings.data && <div className="grid gap-3"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /><Skeleton shape="text" className="h-3.5 w-4/5" /></div>}
        {settings.data && (
          <form key={JSON.stringify(settings.data.overrides)} className="admin-form" onSubmit={event => void save(event)}>
            <label>{t('1:1 verify threshold')}
              <input name="verify" inputMode="decimal" onChange={event => setDraft(event.target.value.trim())} placeholder={`${settings.data.defaults.best_of_samples[0]} / ${settings.data.defaults.mean[0]}`} defaultValue={settings.data.overrides.palm_verify_threshold ?? ''} />
            </label>
            <label>{t('1:N identify threshold')}
              <input name="identify" inputMode="decimal" placeholder={`${settings.data.defaults.best_of_samples[1]} / ${settings.data.defaults.mean[1]}`} defaultValue={settings.data.overrides.palm_identify_threshold ?? ''} />
            </label>
            <p className="admin-hint">{t('Placeholder: default with sample matching / for older templates.')} {t('Leave empty to use the calibrated default.')} {t('Lower thresholds accept more genuine palms and also more look-alikes. The defaults were calibrated on Tongji images, not webcam frames.')}</p>
            <div className="admin-actions">
              <button type="submit" className="admin-btn admin-btn-primary" disabled={saving}>{saving ? t('Saving…') : t('Save changes')}</button>
              <button type="button" className="admin-btn" onClick={event => void save(event as unknown as FormEvent<HTMLFormElement>, true)}>{t('Reset to defaults')}</button>
            </div>
          </form>
        )}
      </section>
    </div>
  )
}
