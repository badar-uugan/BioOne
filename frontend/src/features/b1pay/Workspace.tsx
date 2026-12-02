import { ArrowLeft, RotateCcw, ScanLine, Wallet } from 'lucide-react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { usePayClient } from './data/client'
import { resetPayDemo } from './data/demo'
import { useB1payLanguage } from './i18n'
import { ModeBadge } from './ModeBadge'
import { product } from './product'
import '../../shared/product-pages.css'
import './b1pay.css'

const roles = [
  { to: '/b1pay/pos', label: 'Checkout', icon: ScanLine },
  { to: '/b1pay/wallet', label: 'My wallet', icon: Wallet },
]

export function Workspace() {
  const { t } = useB1payLanguage()
  const client = usePayClient()
  return (
    <article className="service-page b1pay-app" data-product={product.name}>
      <div className="container b1pay-shell">
        <header className="b1pay-head">
          <Link className="service-back" to={product.path}><ArrowLeft size={16} />B1Pay</Link>
          <div className="b1pay-head-row">
            <nav className="b1pay-roles" aria-label={t('Demo role')}>
              {roles.map(({ to, label, icon: Icon }) => (
                <NavLink key={to} to={to} className={({ isActive }) => (isActive ? 'is-active' : undefined)}>
                  <Icon size={16} aria-hidden="true" />{t(label)}
                </NavLink>
              ))}
            </nav>
            <div className="b1pay-head-tools">
              <ModeBadge mode={client?.mode} />
              <span className="b1pay-demo-badge">{t('Demo role · sign-in comes later')}</span>
              {client?.mode === 'demo' && (
                <button type="button" className="b1pay-ghost" onClick={resetPayDemo}><RotateCcw size={15} aria-hidden="true" />{t('Reset demo')}</button>
              )}
            </div>
          </div>
        </header>
        <Outlet />
      </div>
    </article>
  )
}
