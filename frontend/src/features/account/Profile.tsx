import { useEffect, useState, type ReactNode } from 'react'
import { Button } from 'glisse'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown, GraduationCap, Hand, HeartPulse, Plus, Save, ScanFace, ShieldCheck, TicketCheck, Wallet } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useLanguage } from '../../app/language'
import { PasswordInput } from '../../shared/PasswordInput'
import { DatePick } from '../../shared/DatePick'
import { refreshAccount } from '../../shared/session'
import { refreshB1attendSession, updateDemoProfile, useB1attendSession } from '../b1attend/data/auth'
import { api } from './api'
import { AvatarPicker } from './AvatarPicker'
import { cachedProfile, loadProfile, storeProfile, type Profile } from './profileData'
import { PinInput } from './PinInput'
import { programGroups, programs } from './programs'
import { findUniversity, isValidStudentId, normalizeStudentId, universities } from './universities'
import './register.css'
import './account.css'

type ServiceId = 'b1pay' | 'b1attend' | 'b1pass' | 'b1care'
const SERVICES: { id: ServiceId; name: string; summary: string; icon: typeof Wallet; tone: string }[] = [
  { id: 'b1pay', name: 'B1Pay', summary: 'Pay with biometrics', icon: Wallet, tone: '#194ed2' },
  { id: 'b1attend', name: 'B1Attend', summary: 'Record class attendance', icon: GraduationCap, tone: '#0f8a7e' },
  { id: 'b1pass', name: 'B1Pass', summary: 'Tickets and memberships', icon: TicketCheck, tone: '#b8860b' },
  { id: 'b1care', name: 'B1Care', summary: 'Clinic visits and appointments', icon: HeartPulse, tone: '#d62839' },
]
const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']
const isEasyPin = (pin: string) => new Set(pin).size === 1 || '0123456789'.includes(pin) || '9876543210'.includes(pin)

const activateErrors: Record<string, string> = {
  bad_credentials: 'The password is not correct.',
  already_active: 'This solution is already on your account.',
  b1pay_required: 'B1Pass and B1Care need B1Pay. Add B1Pay first.',
  account_unavailable: 'This student ID is already registered to someone else.',
  palm_consent_required: 'Please allow the use of your palm and face for this solution.',
  pin_required: 'Set a 4-digit PIN that is not a simple sequence.',
  student_profile_required: 'Choose your university and enter your student ID.',
  invalid_input: 'Check the form.',
  too_many_requests: 'Too many attempts. Wait a minute and try again.',
  login_required: 'Your sign-in has expired. Log in again.',
  network: 'The server could not be reached.',
}

const errorText: Record<string, string> = {
  account_unavailable: 'This email, phone number or student ID cannot be used.',
  invalid_input: 'Check the form: name, a valid email, a phone number of 6–15 digits and a student ID of 4–16 letters or digits.',
  login_required: 'Your sign-in has expired. Log in again.',
  too_many_requests: 'Too many attempts. Wait a minute and try again.',
  network: 'The server could not be reached.',
}

/** /profile: the signed-in person edits their own details. The server takes the account from the session cookie. */
export function Profile() {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const demo = useB1attendSession()
  const isDemo = demo?.mode === 'demo'
  const cached = isDemo ? undefined : cachedProfile() // another route read it a moment ago: show it at once
  const [form, setForm] = useState({
    fullName: isDemo && demo ? demo.name : cached?.full_name ?? '', email: isDemo && demo ? demo.email : cached?.email ?? '',
    phone: cached?.phone ?? '', studentId: cached?.student?.student_id ?? '', program: cached?.student?.program ?? '',
  })
  const [avatar, setAvatar] = useState<string | null>(cached?.avatar ?? null)
  const initial = (form.fullName.trim()[0] ?? '?').toUpperCase()
  const [student, setStudent] = useState(Boolean(cached?.student))
  const [username, setUsername] = useState(cached?.username ?? '')
  const [prof, setProf] = useState<Profile | null>(cached ?? null)
  const { hash } = useLocation()
  const [detailsOpen, setDetailsOpen] = useState(false) // closed by default; the solutions and biometrics come first
  const [loading, setLoading] = useState(!isDemo && !cached)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (isDemo) return
    let alive = true
    const seeded = Boolean(cached)
    void (async () => {
      await loadProfile() // joins a request already in flight; the cache decides whether it is fresh enough
      if (!alive) return
      const p = cachedProfile()
      if (!p) {
        const unauthorised = await fetch('/api/auth/me', { credentials: 'same-origin' }).then(r => r.status === 401, () => false)
        if (!alive) return
        if (unauthorised) return navigate('/login', { replace: true })
        setError('network'); setLoading(false); return
      }
      if (!seeded) setForm({ fullName: p.full_name, email: p.email ?? '', phone: p.phone ?? '', studentId: p.student?.student_id ?? '', program: p.student?.program ?? '' })
      if (!seeded) { setAvatar(p.avatar); setStudent(Boolean(p.student)); setUsername(p.username) }
      setProf(p); setLoading(false)
    })()
    return () => { alive = false }
  }, [isDemo]) // eslint-disable-line react-hooks/exhaustive-deps -- load once per account type
  useEffect(() => {
    if (!loading && hash === '#services') document.getElementById('services')?.scrollIntoView({ block: 'start' })
  }, [loading, hash])
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => { setForm(value => ({ ...value, [key]: event.target.value })); setSaved(false); setError('') }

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
    if (response.ok) { setSaved(true); await loadProfile(); await refreshB1attendSession(); return }
    setError(response.status === 409 ? 'account_unavailable' : response.status === 401 ? 'login_required' : response.status === 422 ? 'invalid_input' : response.status === 429 ? 'too_many_requests' : 'network')
  }

  return (
    <>
        <header className="acct-id">
          {isDemo || loading ? (
            <span className="acct-avatar" aria-hidden="true">{avatar ? <img src={avatar} alt="" /> : initial}</span>
          ) : (
            <AvatarPicker avatar={avatar} initial={initial} onError={() => setError('invalid_input')}
              onPhoto={url => { setAvatar(url); setSaved(false); setError('') }} onRemove={() => { setAvatar(null); setSaved(false) }} />
          )}
          <div className="acct-id-text">
            <h1>{form.fullName || t('Profile')}</h1>
            {username && <small>@{username}</small>}
          </div>
        </header>
        {isDemo && <p className="form-note">{t('Demo teacher: changes apply to this browser tab only.')}</p>}
        {loading ? <><i className="acct-skel acct-skel-card" /><i className="acct-skel acct-skel-card" /></> : (
          <>
            <section className="acct-card acct-drop" aria-labelledby="pd-title">
              <Button type="button" variant="glass" size="lg" className="acct-drop-btn" aria-expanded={detailsOpen} aria-controls="pd-body" onClick={() => setDetailsOpen(open => !open)}>
                <span id="pd-title">{t('Personal details')}</span>
                <ChevronDown size={18} aria-hidden="true" className={`acct-drop-chevron${detailsOpen ? ' is-open' : ''}`} />
              </Button>
              <AnimatePresence initial={false}>
              {detailsOpen && (
              <motion.div id="pd-body" className="acct-drop-body" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}>
              <form className="acct-form" onSubmit={submit} noValidate>
                <div className="acct-grid">
                  <label className="register-field is-wide"><span>{t('Full name')}</span><input value={form.fullName} onChange={set('fullName')} autoComplete="name" required /></label>
                  <label className="register-field"><span>{t('Email')}</span><input type="email" value={form.email} onChange={set('email')} autoComplete="email" /></label>
                  {!isDemo && <label className="register-field"><span>{t('Phone number')}</span><input value={form.phone} onChange={set('phone')} inputMode="tel" autoComplete="tel" /></label>}
                  {student && (
                    <>
                      <label className="register-field"><span>{t('Student ID')}</span><input value={form.studentId} onChange={set('studentId')} autoCapitalize="characters" autoComplete="off" /></label>
                      <label className="register-field"><span>{t('Program')}</span><input value={form.program} onChange={set('program')} /></label>
                    </>
                  )}
                </div>
                {error && <p className="form-error" role="alert">{t(errorText[error] ?? errorText.network)}</p>}
                {saved && <p className="form-note form-note-ok" role="status">{t('Profile saved.')}</p>}
                <div className="actions">
                  <button className="btn btn-primary" disabled={busy}><Save size={16} aria-hidden="true" /> {busy ? t('Saving…') : t('Save changes')}</button>
                </div>
              </form>
              </motion.div>
              )}
              </AnimatePresence>
            </section>
            {!isDemo && prof && (
              <>
                <Solutions prof={prof} onChange={async next => { storeProfile(next); setProf(next); setStudent(Boolean(next.student)); await refreshAccount(); await refreshB1attendSession() }} />
                <BiometricSummary prof={prof} />
              </>
            )}
          </>
        )}
    </>
  )
}

function Section({ id, title, text, children }: { id?: string; title: string; text?: string; children: ReactNode }) {
  const { t } = useLanguage()
  return (
    <section className="acct-card" id={id} aria-label={t(title)}>
      <header className="acct-card-head"><div><h2>{t(title)}</h2>{text && <p>{t(text)}</p>}</div></header>
      {children}
    </section>
  )
}

/** The four solutions: the ones on this account, and a short form to add each of the others. */
function Solutions({ prof, onChange }: { prof: Profile; onChange: (next: Profile) => Promise<void> }) {
  const { t } = useLanguage()
  const [open, setOpen] = useState<ServiceId | null>(null)
  return (
    <Section id="services" title="Your solutions" text="One account for all of them. Add another whenever you need it.">
      <ul className="svc-list">
        {SERVICES.map(({ id, name, summary, icon: Icon, tone }) => {
          const on = prof.services.includes(id)
          const needsPay = (id === 'b1pass' || id === 'b1care') && !prof.services.includes('b1pay')
          return (
            <li key={id} className={`svc-item${open === id ? ' is-open' : ''}`} style={{ '--tone': tone } as React.CSSProperties}>
              <div className="svc-row">
                <span className="svc-icon" aria-hidden="true"><Icon size={20} /></span>
                <span className="svc-text"><strong>{name}</strong><small>{t(summary)}</small></span>
                {on
                  ? <span className="svc-on"><Check size={14} strokeWidth={3} aria-hidden="true" />{t('Active')}</span>
                  : <button type="button" className="btn btn-secondary svc-add" aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)}>
                    <Plus size={16} aria-hidden="true" />{t('Add')}
                  </button>}
              </div>
              {!on && open === id && (
                needsPay
                  ? <p className="form-note svc-note">{t('B1Pass and B1Care need B1Pay. Add B1Pay first.')}</p>
                  : <AddService id={id} onDone={async next => { setOpen(null); await onChange(next) }} />
              )}
            </li>
          )
        })}
      </ul>
    </Section>
  )
}

function AddService({ id, onDone }: { id: ServiceId; onDone: (next: Profile) => Promise<void> }) {
  const { t, language } = useLanguage()
  const [f, setF] = useState({ password: '', consent: false, pin: '', pinConfirm: '', university: '', studentId: '', program: programs[0], birthDate: '', sex: '', bloodType: '' })
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (key: keyof typeof f) => (e: { target: { value: string } }) => setF(v => ({ ...v, [key]: e.target.value }))
  const needsConsent = id === 'b1pay' || id === 'b1attend'

  const problems: string[] = []
  if (!f.password) problems.push('password')
  if (needsConsent && !f.consent) problems.push('consent')
  if (id === 'b1pay' && (!/^\d{4}$/.test(f.pin) || isEasyPin(f.pin) || f.pin !== f.pinConfirm)) problems.push('pin')
  if (id === 'b1attend' && (!findUniversity(f.university) || !isValidStudentId(f.university, f.studentId))) problems.push('student')
  if (id === 'b1care' && f.birthDate && f.birthDate > new Date().toISOString().slice(0, 10)) problems.push('birth')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setTried(true)
    if (problems.length) return
    setBusy(true); setError('')
    const response = await api<Profile>('/api/auth/services', {
      service: id, password: f.password, consent: f.consent,
      pin: id === 'b1pay' ? f.pin : undefined,
      b1attend: id === 'b1attend' ? { university: f.university, student_id: normalizeStudentId(f.studentId), program: f.program } : undefined,
      b1care_birth_date: id === 'b1care' && f.birthDate ? f.birthDate : undefined,
      b1care_sex: id === 'b1care' && f.sex ? f.sex : undefined,
      b1care_blood_type: id === 'b1care' && f.bloodType ? f.bloodType : undefined,
    })
    setBusy(false)
    if (!response.ok) return setError(response.code in activateErrors ? response.code : response.status === 422 ? 'invalid_input' : response.status === 429 ? 'too_many_requests' : 'network')
    await onDone(response.data)
  }
  const bad = (key: string) => tried && problems.includes(key)

  return (
    <form className="svc-form" onSubmit={e => void submit(e)} noValidate>
      {id === 'b1pay' && (
        <div className="pin-pair">
          <PinInput label={t('Wallet PIN')} value={f.pin} onChange={v => setF(x => ({ ...x, pin: v }))} hint={t('4 digits. Asked at the POS for large payments.')} />
          <PinInput label={t('Confirm PIN')} value={f.pinConfirm} onChange={v => setF(x => ({ ...x, pinConfirm: v }))} enterKeyHint="done"
            error={bad('pin') ? t('Set a 4-digit PIN that is not a simple sequence.') : undefined} />
        </div>
      )}
      {id === 'b1attend' && (
        <>
          <label className="register-field">
            {t('University')}
            <select value={f.university} onChange={set('university')} aria-invalid={bad('student') && !findUniversity(f.university)}>
              <option value="" disabled>{t('Choose your university')}</option>
              {universities.map(u => <option key={u.id} value={u.id}>{u.short} · {u.name}</option>)}
            </select>
          </label>
          <div className="form-row">
            <label className={`register-field${bad('student') && findUniversity(f.university) ? ' has-error' : ''}`}>
              {t('Student ID')}
              <input value={f.studentId} onChange={set('studentId')} disabled={!f.university} autoCapitalize="characters" autoComplete="off" placeholder={findUniversity(f.university)?.example ?? ''} />
              <small>{t(findUniversity(f.university)?.rule ?? 'Choose your university first.')}</small>
            </label>
            <label className="register-field">
              {t('Program')}
              <select value={f.program} onChange={set('program')}>
                {programGroups.map(g => <optgroup key={g.group} label={t(g.group)}>{g.programs.map(p => <option key={p} value={p}>{t(p)}</option>)}</optgroup>)}
              </select>
            </label>
          </div>
          {bad('student') && <p className="form-error" role="alert">{t('Choose your university and enter your student ID.')}</p>}
        </>
      )}
      {id === 'b1pass' && <p className="form-note form-note-ok"><ShieldCheck size={16} aria-hidden="true" /> {t('Your passes gather in the B1Pass wallet. Tickets are paid from the B1Pay wallet.')}</p>}
      {id === 'b1care' && (
        <>
          <DatePick dark accent="#3b6df0" label={t('Date of birth')} value={f.birthDate} locale={language === 'mn' ? 'mn-MN' : 'en-US'} onChange={v => setF(x => ({ ...x, birthDate: v }))}
            error={bad('birth') ? t('Enter a date of birth in the past.') : undefined} />
          <fieldset className="form-radios">
            <legend>{t('Sex (optional)')}</legend>
            {([['male', 'Male'], ['female', 'Female'], ['unspecified', 'Prefer not to say']] as const).map(([value, label]) => (
              <label key={value} className={f.sex === value ? 'is-on' : ''}>
                <input type="radio" name="sex" value={value} checked={f.sex === value} onChange={() => setF(x => ({ ...x, sex: value }))} />
                <i aria-hidden="true" />{t(label)}
              </label>
            ))}
          </fieldset>
          <label className="register-field">
            {t('Blood type (optional)')}
            <select value={f.bloodType} onChange={set('bloodType')}>
              <option value="">{t('Not sure / fill in later')}</option>
              {BLOOD_TYPES.map(b => <option key={b} value={b}>{b.replace('-', '−')}</option>)}
            </select>
          </label>
          <p className="form-note form-note-ok"><ShieldCheck size={16} aria-hidden="true" /> {t('A demo health profile. You can add more details later, in your B1Care portal. Nothing medical is asked here.')}</p>
        </>
      )}
      {needsConsent && (
        <label className={`consent-card${f.consent ? ' is-on' : ''}${bad('consent') ? ' has-error' : ''}`}>
          <input type="checkbox" checked={f.consent} onChange={e => setF(x => ({ ...x, consent: e.target.checked }))} />
          <span><strong>{id === 'b1pay' ? 'B1Pay' : 'B1Attend'}</strong>
            <small>{t(id === 'b1pay'
              ? 'I allow B1Pay to use my palm and face templates to find my account at the POS (1:N). A match alone never moves money.'
              : 'I allow B1Attend to use my palm and face templates to record my class attendance.')}</small></span>
        </label>
      )}
      <label className={`register-field${bad('password') ? ' has-error' : ''}`}>
        {t('Confirm with your password')}
        <PasswordInput value={f.password} onChange={set('password')} autoComplete="current-password" />
      </label>
      {error && <p className="form-error" role="alert">{t(activateErrors[error])}</p>}
      <div className="actions">
        <button className="btn btn-primary" disabled={busy}><Plus size={16} aria-hidden="true" /> {busy ? t('Saving…') : t('Add solution')}</button>
      </div>
    </form>
  )
}

/** Palm and face in short: status, and a link to the page where they are changed. */
function BiometricSummary({ prof }: { prof: Profile }) {
  const { t } = useLanguage()
  return (
    <Section id="biometrics" title="Palm and face" text="Each one can be changed once a day. Only a template is stored, never the photos.">
      <ul className="svc-list">
        {([['palm', Hand, prof.palm_enrolled], ['face', ScanFace, prof.face_enrolled]] as const).map(([modality, Icon, enrolled]) => (
          <li key={modality} className="svc-item">
            <div className="svc-row">
              <span className="svc-icon" aria-hidden="true"><Icon size={20} /></span>
              <span className="svc-text"><strong>{t(modality === 'palm' ? 'Palm' : 'Face')}</strong><small>{t(enrolled ? 'Enrolled' : 'Not enrolled')}</small></span>
            </div>
          </li>
        ))}
      </ul>
      <div className="actions"><Link className="btn btn-secondary" to="/profile/biometrics"><ShieldCheck size={16} aria-hidden="true" /> {t('Manage palm and face')}</Link></div>
    </Section>
  )
}
