import { NavLink } from 'react-router-dom'
import { useLanguage } from '../../app/language'

/** The two pages of the account centre: personal details and solutions, and palm and face. */
export function AccountTabs() {
  const { t } = useLanguage()
  return (
    <nav className="acct-tabs" aria-label={t('Account')}>
      <NavLink to="/profile" end>{t('Profile')}</NavLink>
      <NavLink to="/profile/biometrics">{t('Biometrics and security')}</NavLink>
    </nav>
  )
}
