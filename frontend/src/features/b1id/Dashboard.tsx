import { ArrowLeft, ClipboardList, GraduationCap, LogOut, RotateCcw, ScanLine } from 'lucide-react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { signOut, useB1idSession } from './data/auth'
import { resetDemo } from './data/store'
import { useB1idLanguage as useLanguage } from './i18n'
import { DeleteAccount } from './DeleteAccount'
import { Student } from './Student'
import { Teacher } from './Teacher'
import { Avatar } from './ui'
import '../../shared/product-pages.css'
import './b1id.css'

/** /b1id/dashboard: one route, the signed-in account's role picks the view. */
export function Dashboard() {
  const { t } = useLanguage()
  const session = useB1idSession()
  const navigate = useNavigate()
  if (!session) return <Navigate to="/b1id/login" replace />
  const teacher = session.role === 'teacher'
  const RoleIcon = teacher ? ClipboardList : GraduationCap

  return (
    <article className="service-page b1id-app" data-product="B1ID">
      <div className="container b1id-shell">
        <header className="b1id-head">
          <Link className="service-back" to="/b1id"><ArrowLeft size={16} />B1ID</Link>
          <div className="b1id-head-row">
            <div className="b1id-whoami">
              <Avatar name={session.name} />
              <span>
                <strong>{session.name}</strong>
                <small><RoleIcon size={14} aria-hidden="true" />{t(teacher ? 'Teacher' : 'Student')}{session.studentId ? ` · ${session.studentId}` : ''}</small>
              </span>
            </div>
            <div className="b1id-head-tools">
              <span className={`b1id-mode is-${session.mode}`}>{t(session.mode === 'api' ? 'BioOne account' : 'Demo account')}</span>
              {teacher && <Link className="b1id-ghost" to="/demo-checkin"><ScanLine size={15} aria-hidden="true" />{t('Classroom terminal')}</Link>}
              {teacher && <button type="button" className="b1id-ghost" onClick={resetDemo}><RotateCcw size={15} aria-hidden="true" />{t('Reset demo')}</button>}
              <DeleteAccount session={session} />
              <button type="button" className="b1id-ghost" onClick={async () => { await signOut(); navigate('/b1id') }}>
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
