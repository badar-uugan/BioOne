import { ArrowLeft, ClipboardList, GraduationCap, LogOut, UserRound } from 'lucide-react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { signOut, useB1attendSession } from './data/auth'
import { useB1attendLanguage as useLanguage } from './i18n'
import { DeleteAccount } from './DeleteAccount'
import { useB1attendTheme } from './data/theme'
import { ThemeToggle } from './ThemeToggle'
import { Student } from './Student'
import { Teacher } from './Teacher'
import { Avatar } from './ui'
import '../../shared/product-pages.css'
import './b1attend.css'
import { ProductName } from '../../shared/ProductName'

/** /b1attend/dashboard: one route, the signed-in account's role picks the view. */
export function Dashboard() {
  const { t } = useLanguage()
  const session = useB1attendSession()
  const navigate = useNavigate()
  const theme = useB1attendTheme()
  if (!session) return <Navigate to="/b1attend/login" replace />
  const teacher = session.role === 'teacher'
  const RoleIcon = teacher ? ClipboardList : GraduationCap

  return (
    <article className="service-page b1attend-app" data-product="B1Attend" data-theme={theme}>
      <div className="container b1attend-shell">
        <header className="b1attend-head">
          <Link className="service-back" to="/b1attend"><ArrowLeft size={16} /><ProductName name="B1Attend" /></Link>
          <div className="b1attend-head-row">
            <div className="b1attend-whoami">
              <Avatar name={session.name} src={session.avatar} />
              <span>
                <strong>{session.name}</strong>
                <small><RoleIcon size={14} aria-hidden="true" />{t(teacher ? 'Teacher' : 'Student')}{session.studentId ? ` · ${session.studentId}` : ''}</small>
              </span>
            </div>
            <div className="b1attend-head-tools">
              <span className={`b1attend-mode is-${session.mode}`}>{t(session.mode === 'api' ? 'BioOne account' : 'Demo account')}</span>
              <ThemeToggle />
              <Link className="b1attend-ghost" to="/profile?from=b1attend"><UserRound size={15} aria-hidden="true" />{t('Profile')}</Link>
              {!teacher && <DeleteAccount session={session} />}
              <button type="button" className="b1attend-ghost" onClick={async () => { await signOut(); navigate('/b1attend') }}>
                <LogOut size={15} aria-hidden="true" />{t('Sign out')}
              </button>
            </div>
          </div>
        </header>
        {teacher ? <Teacher teacherId={session.teacherId ?? 'T-01'} /> : <Student session={session} />}
      </div>
    </article>
  )
}
