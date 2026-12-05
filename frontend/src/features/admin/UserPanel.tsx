import { useState, type FormEvent } from 'react'
import { Hand, ScanFace, X } from 'lucide-react'
import { call, useFetch, type University, type UserDetail } from './api'
import { EnrollDialog } from './EnrollDialog'
import { EventLine } from './Activity'
import { useAdminLanguage } from './i18n'
import { dateTime } from './format'

const universities: { id: University; label: string }[] = [
  { id: 'num', label: 'NUM' }, { id: 'muls', label: 'MULS' }, { id: 'must', label: 'MUST' },
]

/** Right-hand panel: edit one account, manage its palm and face templates, read its recent activity. */
export function UserPanel({ userId, onClose, onChanged }: { userId: string; onClose: () => void; onChanged: () => void }) {
  const { t, reason } = useAdminLanguage()
  const { data: user, error, reload } = useFetch<UserDetail>(`/users/${userId}`)
  const [enroll, setEnroll] = useState<'palm' | 'face' | null>(null)
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [saving, setSaving] = useState(false)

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
    setMessage(null)
    const result = await call('PATCH', `/users/${userId}`, patch)
    setSaving(false)
    if (!result.ok) return setMessage({ kind: 'error', text: reason(result.code) })
    setMessage({ kind: 'ok', text: t('Saved.') })
    reload()
    onChanged()
  }

  async function remove(modality: 'palm' | 'face') {
    const result = await call('DELETE', `/users/${userId}/biometric/${modality}`)
    if (!result.ok) return setMessage({ kind: 'error', text: reason(result.code) })
    reload()
    onChanged()
  }

  const template = (modality: 'palm' | 'face') => user?.templates.find(item => item.modality === modality)

  return (
    <aside className="admin-panel" aria-label={user?.full_name ?? t('Details')}>
      <header className="admin-panel-head">
        <div>
          <h2>{user?.full_name ?? '…'}</h2>
          {user && <p className="admin-muted">@{user.username} · {t('Registered')} {dateTime(user.created_at, false)}</p>}
        </div>
        <button type="button" className="admin-icon-btn" onClick={onClose} aria-label={t('Close')}><X size={18} aria-hidden="true" /></button>
      </header>

      {error && <p role="alert" className="admin-error">{reason(error)}</p>}
      {!user && !error && <p className="admin-muted">{t('Loading…')}</p>}

      {user && (
        <div className="admin-panel-body">
          <form key={user.events[0]?.at ?? user.id} onSubmit={event => void save(event)} className="admin-form">
            <h3>{t('Details')}</h3>
            <label>{t('Full name')}<input name="full_name" defaultValue={user.full_name} required minLength={2} maxLength={100} /></label>
            <div className="admin-two">
              <label>{t('Email')}<input name="email" type="email" defaultValue={user.email ?? ''} autoComplete="off" /></label>
              <label>{t('Phone')}<input name="phone" type="tel" defaultValue={user.phone ?? ''} autoComplete="off" /></label>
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
              <button type="submit" className="admin-btn admin-btn-primary" disabled={saving}>{saving ? t('Saving…') : t('Save changes')}</button>
              {message && <span role={message.kind === 'error' ? 'alert' : 'status'} className={message.kind === 'ok' ? 'admin-ok' : 'admin-error'}>{message.text}</span>}
            </div>
          </form>

          <section>
            <h3>{t('Biometrics')}</h3>
            <div className="admin-bio">
              {(['palm', 'face'] as const).map(modality => {
                const item = template(modality)
                const Icon = modality === 'palm' ? Hand : ScanFace
                return (
                  <div key={modality} className="admin-bio-card">
                    <div className="admin-bio-title"><Icon size={18} aria-hidden="true" /><strong>{t(modality === 'palm' ? 'Palm' : 'Face')}</strong>
                      <span className={`admin-pill ${item ? 'is-ok' : ''}`}>{t(item ? 'Enrolled' : 'Not enrolled')}</span>
                    </div>
                    {item && (
                      <p className="admin-muted">
                        {dateTime(item.enrolled_at, false)}{item.quality !== null && <> · {t('Quality')} {item.quality}</>}
                        {item.best_of_samples && <> · {t('Best-of-samples matching')}</>}
                      </p>
                    )}
                    <div className="admin-actions">
                      <button type="button" className="admin-btn" onClick={() => setEnroll(modality)}>
                        {t(item ? 'Register again' : modality === 'palm' ? 'Register palm' : 'Register face')}
                      </button>
                      {item && <button type="button" className="admin-btn admin-btn-danger" onClick={() => void remove(modality)}>{t('Remove')}</button>}
                    </div>
                  </div>
                )
              })}
            </div>
            {user.consents.length > 0 && (
              <p className="admin-hint">{t('Consent')}: {user.consents.map(c => `${c.service} · ${c.modality} · ${c.status}`).join('; ')}</p>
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

      {enroll && <EnrollDialog userId={userId} modality={enroll} onClose={() => setEnroll(null)} onSaved={() => { reload(); onChanged() }} />}
    </aside>
  )
}
