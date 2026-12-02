import { ArrowLeft, ClipboardList, GraduationCap, RotateCcw } from 'lucide-react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { useB1idLanguage as useLanguage } from './i18n'
import { resetDemo } from './data/store'
import { product } from './product'
import '../../shared/product-pages.css'
import './b1id.css'

const roles = [
  { to: '/b1id/teacher', label: 'Instructor', icon: ClipboardList },
  { to: '/b1id/student', label: 'Student', icon: GraduationCap },
]

export function Workspace() {
  const { t } = useLanguage()
  return (
    <article className="service-page b1id-app" data-product={product.name}>
      <div className="container b1id-shell">
        <header className="b1id-head">
          <Link className="service-back" to={product.path}><ArrowLeft size={16} />B1ID</Link>
          <div className="b1id-head-row">
            <nav className="b1id-roles" aria-label={t('Demo role')}>
              {roles.map(({ to, label, icon: Icon }) => (
                <NavLink key={to} to={to} className={({ isActive }) => (isActive ? 'is-active' : undefined)}>
                  <Icon size={16} aria-hidden="true" />{t(label)}
                </NavLink>
              ))}
            </nav>
            <div className="b1id-head-tools">
              <span className="b1id-demo-badge">{t('Demo role · sign-in comes later')}</span>
              <button type="button" className="b1id-ghost" onClick={resetDemo}>
                <RotateCcw size={15} aria-hidden="true" />{t('Reset demo')}
              </button>
            </div>
          </div>
        </header>
        <Outlet />
      </div>
    </article>
  )
}
