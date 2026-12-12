import { CheckCircle2, CircleAlert, Fingerprint, Hand, LogOut, Moon, ScanFace, ScanLine, Sun, SunMoon, UserRound } from 'lucide-react'
import { SegmentedControl } from 'glisse'
import { Link, useNavigate } from 'react-router-dom'
import { registrationLink } from '../../account/registration'
import { signOut } from '../data/auth'
import { setTheme, useB1attendTheme, type Theme } from '../data/theme'
import { DeleteAccount } from '../DeleteAccount'
import { useB1attendLanguage as useLanguage } from '../i18n'
import { useAttendContext } from './data'
import { StudentCard } from './StudentCard'
import { GlassCard } from './ui'

const Ok = ({ text }: { text: string }) => <em className="ba-ok"><CheckCircle2 size={15} aria-hidden="true" />{text}</em>
const Missing = ({ text }: { text: string }) => <em className="ba-missing"><CircleAlert size={15} aria-hidden="true" />{text}</em>

export function Settings() {
  const { t, language, setLanguage } = useLanguage()
  const { session } = useAttendContext()
  const theme = useB1attendTheme()
  const navigate = useNavigate()
  const enrolled = session.enrolled
  const canCheckIn = session.b1attendActive && enrolled.length > 0
  const both = enrolled.includes('palm') && enrolled.includes('face')
  return (
    <div className="pw-stack ba-settings">
      <div className="pw-head"><h1>{t('Settings')}</h1><p>{session.email}</p></div>
      <div className="ba-set-grid">
        <div className="ba-set-card"><StudentCard /></div>
        <div className="pw-stack">
          <GlassCard className="pw-card" aria-labelledby="bio-title">
            <h2 id="bio-title"><Fingerprint size={18} aria-hidden="true" />{t('Biometrics and consent')}</h2>
            <ul className="ba-list ba-bio">
              <li className="ba-row"><Hand size={18} aria-hidden="true" /><span className="ba-row-main"><strong>{t('Palm')}</strong></span>{enrolled.includes('palm') ? <Ok text={t('Enrolled')} /> : <Missing text={t('Not enrolled')} />}</li>
              <li className="ba-row"><ScanFace size={18} aria-hidden="true" /><span className="ba-row-main"><strong>{t('Face')}</strong></span>{enrolled.includes('face') ? <Ok text={t('Enrolled')} /> : <Missing text={t('Not enrolled')} />}</li>
              <li className="ba-row"><CheckCircle2 size={18} aria-hidden="true" /><span className="ba-row-main"><strong>{t('B1Attend consent')}</strong></span>{session.b1attendActive ? <Ok text={t('Granted')} /> : <Missing text={t('Not given')} />}</li>
            </ul>
            <p className="pw-muted">{canCheckIn
              ? t('You can check in at the classroom terminal. Only a template is stored, never your photo.')
              : t('Enroll a palm or face and give B1Attend consent before you can check in at the terminal.')}</p>
            {session.mode === 'api'
              ? <Link className={`pw-btn${both ? ' is-ghost' : ''}`} to="/register?enroll=b1attend">{t(both ? 'Register again' : 'Register palm and face')}</Link>
              : !canCheckIn && <Link className="pw-btn" to={registrationLink('/b1attend')}>{t('Enroll in BioOne')}</Link>}
            {session.mode === 'demo' && <p className="pw-fine">{t('Demo account: enrollment status is fictional.')}</p>}
          </GlassCard>

          <GlassCard className="pw-card pw-prefs" aria-labelledby="pref-title">
            <h2 id="pref-title">{t('Preferences')}</h2>
            <div className="pw-set-row">
              <span className="pw-set-label">{t('Language')}</span>
              <SegmentedControl size="lg" aria-label={t('Language')} value={language} onValueChange={v => setLanguage(v as 'mn' | 'en')}
                items={[{ value: 'mn', label: 'Монгол' }, { value: 'en', label: 'English' }]} />
            </div>
            <div className="pw-set-row">
              <span className="pw-set-label"><SunMoon size={18} aria-hidden="true" />{t('Appearance')}</span>
              <SegmentedControl size="lg" aria-label={t('Appearance')} value={theme} onValueChange={v => setTheme(v as Theme)}
                items={[
                  { value: 'light', label: <span className="pw-seg-item"><Sun size={15} aria-hidden="true" />{t('Light')}</span> },
                  { value: 'dark', label: <span className="pw-seg-item"><Moon size={15} aria-hidden="true" />{t('Dark')}</span> },
                ]} />
            </div>
          </GlassCard>

          <GlassCard className="pw-card" aria-labelledby="acct-title">
            <h2 id="acct-title"><UserRound size={18} aria-hidden="true" />{t('Account')}</h2>
            <div className="ba-actions">
              <Link className="pw-btn is-ghost" to="/profile">{t('Personal information')}</Link>
              <Link className="pw-btn is-ghost" to="/b1attend/demo-teacher"><ScanLine size={16} aria-hidden="true" />{t('Teacher demo')}</Link>
              <button type="button" className="pw-btn is-ghost" onClick={async () => { await signOut(); navigate('/b1attend') }}><LogOut size={16} aria-hidden="true" />{t('Sign out')}</button>
              <DeleteAccount session={session} />
            </div>
          </GlassCard>
        </div>
      </div>
    </div>
  )
}
