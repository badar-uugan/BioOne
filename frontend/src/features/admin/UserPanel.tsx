import { useState, type FormEvent } from 'react'
import { Hand, ScanFace, X } from 'lucide-react'
import { Chip } from '@/components/base/badges/chip'
import { Skeleton, SkeletonText } from '@/components/base/skeleton/skeleton'
import { toast } from '@/components/base/toast/toast'
import { call, useFetch, type University, type UserDetail } from './api'
import { EnrollDialog } from './EnrollDialog'
import { EventLine } from './Activity'
import { useAdminLanguage } from './i18n'
import { dateTime, initials } from './format'

const universities: { id: University; label: string }[] = [
  { id: 'num', label: 'NUM' }, { id: 'ufe', label: 'UFE' }, { id: 'muls', label: 'MULS' }, { id: 'must', label: 'MUST' },
]

function PanelSkeleton() {
  return (
    <div className="admin-panel-body" aria-hidden="true">
      <div className="grid gap-3"><Skeleton shape="text" className="h-4 w-24" /><Skeleton className="h-10 w-full" /><div className="admin-two"><Skeleton className="h-10" /><Skeleton className="h-10" /></div><Skeleton className="h-10 w-full" /></div>
      <div className="grid gap-3"><Skeleton shape="text" className="h-4 w-24" /><Skeleton className="h-24 w-full" /><Skeleton className="h-24 w-full" /></div>
      <SkeletonText lines={4} />
    </div>
  )
}

/** Right-hand panel: edit one account, manage its palm and face templates, read its recent activity. */
export function UserPanel({ userId, onClose, onChanged }: { userId: string; onClose: () => void; onChanged: () => void }) {
  const { t, reason } = useAdminLanguage()
  const { data: user, error, reload } = useFetch<UserDetail>(`/users/${userId}`)
  const [enroll, setEnroll] = useState<'palm' | 'face' | null>(null)
  const [confirming, setConfirming] = useState<'palm' | 'face' | null>(null)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!user) return
    const form = new FormData(event.currentTarget)
    const text = (key: string) => String(form.get(key) ?? '').trim()
    const patch: Record<string, unknown> = { full_name: text('full_name'), email: text('email'), phone: text('phone') }
    if (text('status') !== user.status) patch.status = text('status') // only a real change: saving never activates a pending account
    if (text('student_id') || user.student) {
      patch.student = { university: text('university'), student_id: text('student_id'), program: text('program') }
    }
    setSaving(true)
    const result = await call('PATCH', `/users/${userId}`, patch)
    setSaving(false)
    if (!result.ok) return void toast(t('Not saved'), { description: reason(result.code), status: 'error' })
    toast(t('Saved.'), { description: user.full_name, status: 'success' })
    setDirty(false)
    reload()
    onChanged()
  }

  async function remove(modality: 'palm' | 'face') {
    setConfirming(null)
    const result = await call('DELETE', `/users/${userId}/biometric/${modality}`)
    if (!result.ok) return void toast(t('Not removed'), { description: reason(result.code), status: 'error' })
    toast(t(modality === 'palm' ? 'Palm template removed' : 'Face template removed'), { status: 'success' })
    reload()
    onChanged()
  }

  const template = (modality: 'palm' | 'face') => user?.templates.find(item => item.modality === modality)
  const statusColor = { active: 'lime', suspended: 'rose', pending: 'neutral' } as const

  return (
    <aside className="admin-panel" aria-label={user?.full_name ?? t('Details')} aria-busy={!user}>
      <header className="admin-panel-head">
        <div className="admin-panel-who">
          {user ? <span className="admin-avatar" aria-hidden="true">{initials(user.full_name)}</span> : <Skeleton shape="circle" className="size-10" />}
          <div className="grid gap-1">
            {user ? <h2>{user.full_name}</h2> : <Skeleton shape="text" className="h-5 w-40" />}
            {user
              ? <p className="admin-muted text-[.8rem]">@{user.username} · {t('Registered')} {dateTime(user.created_at, false)} <Chip color={statusColor[user.status]} variant="caption" className="ml-1">{t(user.status === 'active' ? 'Active' : user.status === 'suspended' ? 'Suspended' : 'Pending')}</Chip></p>
              : <Skeleton shape="text" className="h-3.5 w-48" />}
          </div>
        </div>
        <button type="button" className="admin-icon-btn" onClick={onClose} aria-label={`${t('Close')} (Esc)`}><X size={18} aria-hidden="true" /></button>
      </header>

      {error && <p role="alert" className="admin-error admin-pad">{reason(error)}</p>}
      {!user && !error && <PanelSkeleton />}

      {user && (
        <div className="admin-panel-body">
          <form key={user.events[0]?.at ?? user.id} onSubmit={event => void save(event)} onChange={() => setDirty(true)} className="admin-form">
            <h3>{t('Details')}</h3>
            <label>{t('Full name')}<input name="full_name" defaultValue={user.full_name} required minLength={2} maxLength={100} /></label>
            <div className="admin-two">
              <label>{t('Email')}<input name="email" type="email" defaultValue={user.email ?? ''} autoComplete="off" placeholder="—" /></label>
              <label>{t('Phone')}<input name="phone" type="tel" defaultValue={user.phone ?? ''} autoComplete="off" placeholder="—" /></label>
            </div>
            <label>{t('Status')}
              <select name="status" defaultValue={user.status}>
                {user.status === 'pending' && <option value="pending" disabled>{t('Pending')}</option>}
                <option value="active">{t('Active')}</option>
                <option value="suspended">{t('Suspended')}</option>
              </select>
            </label>
            <p className="admin-hint">{t('Suspending signs the person out everywhere.')}</p>

            <h3>{t('Student profile')}</h3>
            <div className="admin-two">
              <label>{t('University')}
                <select name="university" defaultValue={user.student?.university ?? 'num'}>
                  {universities.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
                </select>
              </label>
              <label>{t('Student ID')}<input name="student_id" defaultValue={user.student?.student_id ?? ''} maxLength={20} /></label>
            </div>
            <label>{t('Program')}<input name="program" defaultValue={user.student?.program ?? ''} maxLength={80} /></label>

            <div className="admin-actions">
              <button type="submit" className="admin-btn admin-btn-primary" disabled={saving || !dirty}>{saving ? t('Saving…') : t('Save changes')}</button>
              {dirty && <span className="admin-hint" style={{ margin: 0 }}>{t('Unsaved changes')}</span>}
            </div>
          </form>

          <section>
            <h3>{t('Biometrics')}</h3>
            <div className="admin-bio" style={{ marginTop: '.8rem' }}>
              {(['palm', 'face'] as const).map(modality => {
                const item = template(modality)
                const Icon = modality === 'palm' ? Hand : ScanFace
                return (
                  <div key={modality} className="admin-bio-card">
                    <div className="admin-bio-title"><Icon size={18} aria-hidden="true" /><strong>{t(modality === 'palm' ? 'Palm' : 'Face')}</strong>
                      <Chip color={item ? 'lime' : 'neutral'} variant="caption">{t(item ? 'Enrolled' : 'Not enrolled')}</Chip>
                    </div>
                    {item && (
                      <p className="admin-muted text-[.8rem]">
                        {dateTime(item.enrolled_at, false)}{item.quality !== null && <> · {t('Quality')} {item.quality}</>}
                        {item.best_of_samples && <> · {t('Best-of-samples matching')}</>}
                      </p>
                    )}
                    <div className="admin-actions" style={{ marginTop: '.7rem' }}>
                      <button type="button" className="admin-btn" onClick={() => setEnroll(modality)}>
                        {t(item ? 'Register again' : modality === 'palm' ? 'Register palm' : 'Register face')}
                      </button>
                      {item && (confirming === modality
                        ? <>
                            <button type="button" className="admin-btn admin-btn-danger" onClick={() => void remove(modality)} autoFocus>{t('Yes, remove')}</button>
                            <button type="button" className="admin-btn" onClick={() => setConfirming(null)}>{t('Cancel')}</button>
                          </>
                        : <button type="button" className="admin-btn admin-btn-danger" onClick={() => setConfirming(modality)}>{t('Remove')}</button>)}
                    </div>
                  </div>
                )
              })}
            </div>
            {user.consents.length > 0 && (
              <div className="admin-actions" style={{ gap: '.35rem' }}>
                {user.consents.map((c, i) => (
                  <Chip key={i} color={c.status === 'granted' ? 'soft' : 'rose'} variant="caption">{c.service === 'b1pay' ? 'B1Pay' : 'B1Attend'} · {t(c.modality === 'palm' ? 'Palm' : 'Face')}</Chip>
                ))}
              </div>
            )}
          </section>

          <section>
            <h3>{t('Recent activity')}</h3>
            {user.events.length === 0
              ? <p className="admin-muted">{t('No activity yet.')}</p>
              : <ul className="admin-feed">{user.events.slice(0, 10).map((item, index) => <EventLine key={index} item={item} />)}</ul>}
          </section>
        </div>
      )}

      {enroll && <EnrollDialog userId={userId} modality={enroll} onClose={() => setEnroll(null)} onSaved={() => { toast(t('Template saved.'), { status: 'success' }); reload(); onChanged() }} />}
    </aside>
  )
}
