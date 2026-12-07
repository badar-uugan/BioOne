import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Camera, Save, Trash2 } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useLanguage } from '../../app/language'
import { refreshB1attendSession, updateDemoProfile, useB1attendSession } from '../b1attend/data/auth'
import './register.css'

type Profile = {
  full_name: string; email: string | null; phone: string | null; avatar: string | null; username: string
  student: { university: string; student_id: string; program: string } | null
}

const errorText: Record<string, string> = {
  account_unavailable: 'This email, phone number or student ID cannot be used.',
  invalid_input: 'Check the form: name, a valid email, a phone number of 6–15 digits and a student ID of 4–16 letters or digits.',
  login_required: 'Your sign-in has expired. Log in again.',
  too_many_requests: 'Too many attempts. Wait a minute and try again.',
  network: 'The server could not be reached.',
}

/** Square 160 px JPEG from a chosen picture (centre crop), small enough for the 200 KB server limit. */
async function toAvatar(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const size = 160
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const side = Math.min(bitmap.width, bitmap.height)
  canvas.getContext('2d')!.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size)
  return canvas.toDataURL('image/jpeg', 0.85)
}

/** /profile: the signed-in person edits their own details. The server takes the account from the session cookie. */
export function Profile() {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const back = params.get('from') === 'b1pay' ? '/b1pay/dashboard' : '/b1attend/dashboard'
  const demo = useB1attendSession()
  const isDemo = demo?.mode === 'demo'
  const [form, setForm] = useState({ fullName: isDemo && demo ? demo.name : '', email: isDemo && demo ? demo.email : '', phone: '', studentId: '', program: '' })
  const [avatar, setAvatar] = useState<string | null>(null)
  const [student, setStudent] = useState(false)
  const [username, setUsername] = useState('')
  const [loading, setLoading] = useState(!isDemo)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const file = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (isDemo) return
    let alive = true
    void (async () => {
      let response: Response
      try { response = await fetch('/api/auth/profile', { credentials: 'same-origin' }) } catch { if (alive) { setError('network'); setLoading(false) } return }
      if (!alive) return
      if (response.status === 401) return navigate('/b1attend/login', { replace: true })
      if (!response.ok) { setError('network'); setLoading(false); return }
      const p = (await response.json()) as Profile
      setForm({ fullName: p.full_name, email: p.email ?? '', phone: p.phone ?? '', studentId: p.student?.student_id ?? '', program: p.student?.program ?? '' })
      setAvatar(p.avatar); setStudent(Boolean(p.student)); setUsername(p.username); setLoading(false)
    })()
    return () => { alive = false }
  }, [isDemo]) // eslint-disable-line react-hooks/exhaustive-deps -- load once per account type
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => { setForm(value => ({ ...value, [key]: event.target.value })); setSaved(false); setError('') }

  async function pick(event: React.ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0]
    event.target.value = ''
    if (!chosen) return
    if (!chosen.type.startsWith('image/')) return setError('invalid_input')
    try { setAvatar(await toAvatar(chosen)); setSaved(false); setError('') } catch { setError('invalid_input') }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (form.fullName.trim().length < 2) return setError('invalid_input')
    if (isDemo) { updateDemoProfile({ name: form.fullName, email: form.email }); return setSaved(true) }
    setBusy(true)
    let response: Response
    try {
      response = await fetch('/api/auth/profile', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
        body: JSON.stringify({
          full_name: form.fullName.trim(), email: form.email.trim() || null, phone: form.phone.trim() || null, avatar,
          ...(student ? { student_id: form.studentId.trim() || null, program: form.program.trim() || null } : {}),
        }),
      })
    } catch {
      setBusy(false)
      return setError('network')
    }
    setBusy(false)
    if (response.ok) { setSaved(true); await refreshB1attendSession(); return }
    setError(response.status === 409 ? 'account_unavailable' : response.status === 401 ? 'login_required' : response.status === 422 ? 'invalid_input' : response.status === 429 ? 'too_many_requests' : 'network')
  }

  return (
    <main className="registration">
      <div className="registration-card wide">
        <section className="register-step" aria-labelledby="profile-title">
          <div className="register-heading">
            <h1 id="profile-title">{t('Profile')}</h1>
            <p>{username ? `${t('Username')}: ${username}` : t('Edit your personal details.')}</p>
          </div>
          {isDemo && <p className="form-note">{t('Demo teacher: changes apply to this browser tab only.')}</p>}
          {loading ? <p>{t('Loading…')}</p> : (
            <form className="fields" onSubmit={submit} noValidate>
              {!isDemo && (
                <div className="profile-photo">
                  {avatar ? <img src={avatar} alt="" /> : <span aria-hidden="true">{(form.fullName.trim()[0] ?? '?').toUpperCase()}</span>}
                  <div>
                    <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={pick} />
                    <button type="button" className="btn btn-secondary" onClick={() => file.current?.click()}><Camera size={16} aria-hidden="true" /> {t('Change photo')}</button>
                    {avatar && <button type="button" className="btn btn-quiet" onClick={() => { setAvatar(null); setSaved(false) }}><Trash2 size={16} aria-hidden="true" /> {t('Remove photo')}</button>}
                  </div>
                </div>
              )}
              <label className="register-field"><span>{t('Full name')}</span><input value={form.fullName} onChange={set('fullName')} autoComplete="name" required /></label>
              <label className="register-field"><span>{t('Email')}</span><input type="email" value={form.email} onChange={set('email')} autoComplete="email" /></label>
              {!isDemo && <label className="register-field"><span>{t('Phone number')}</span><input value={form.phone} onChange={set('phone')} inputMode="tel" autoComplete="tel" /></label>}
              {student && (
                <div className="form-row">
                  <label className="register-field"><span>{t('Student ID')}</span><input value={form.studentId} onChange={set('studentId')} autoCapitalize="characters" autoComplete="off" /></label>
                  <label className="register-field"><span>{t('Program')}</span><input value={form.program} onChange={set('program')} /></label>
                </div>
              )}
              {error && <p className="form-error" role="alert">{t(errorText[error] ?? errorText.network)}</p>}
              {saved && <p className="form-note" role="status">{t('Profile saved.')}</p>}
              <div className="actions">
                <Link className="btn btn-secondary" to={back}><ArrowLeft size={16} aria-hidden="true" /> {t('Back')}</Link>
                <button className="btn btn-primary" disabled={busy}><Save size={16} aria-hidden="true" /> {busy ? t('Saving…') : t('Save changes')}</button>
              </div>
            </form>
          )}
        </section>
      </div>
    </main>
  )
}
