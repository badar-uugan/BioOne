import { Outlet } from 'react-router-dom'
import { AccountBackdrop } from './AccountBackdrop'
import { AccountTabs } from './AccountTabs'
import './register.css'
import './account.css'

/** Shared frame of /profile and /profile/biometrics: the ASCII backdrop and the tabs stay mounted while only the page below them changes. */
export function AccountLayout() {
  return (
    <main className="registration acct">
      <AccountBackdrop />
      <div className="acct-wrap">
        <AccountTabs />
        <div className="acct-page"><Outlet /></div>
      </div>
    </main>
  )
}
