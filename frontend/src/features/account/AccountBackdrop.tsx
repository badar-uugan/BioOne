import { SiteBackdrop } from '../../shared/SiteBackdrop'

/** Same ASCII gradient as the home page behind a page of the account area; it fades into the page colour at the bottom, like on home. */
export function AccountBackdrop() {
  return (
    <div className="acct-ascii" aria-hidden="true">
      <SiteBackdrop />
    </div>
  )
}
