import { useEffect, useRef, useState } from 'react'
import { Trash2, TriangleAlert } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { deleteAccount, type B1attendSession } from './data/auth'
import { useB1attendLanguage as useLanguage } from './i18n'

const errorText: Record<string, string> = {
  unsupported: 'The server cannot delete accounts yet. Your account was not deleted.',
  network: 'Could not reach the server. Your account was not deleted.',
}

/** "Delete account" button + confirmation modal. After deletion the session is cleared and the user lands on the login page. */
export function DeleteAccount({ session }: { session: B1attendSession }) {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const cancelRef = useRef<HTMLButtonElement>(null)

  const close = () => { if (!busy) { setOpen(false); setConfirmed(false); setError('') } }

  useEffect(() => {
    if (!open) return
    cancelRef.current?.focus()
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !busy) { setOpen(false); setConfirmed(false); setError('') } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, busy])

  async function confirm() {
    setBusy(true)
    const result = await deleteAccount()
    setBusy(false)
    if (result.ok) navigate('/b1attend/login', { replace: true })
    else setError(result.reason)
  }

  return (
    <>
      <button type="button" className="b1attend-ghost is-danger" onClick={() => setOpen(true)}>
        <Trash2 size={15} aria-hidden="true" />{t('Delete account')}
      </button>
      {open && (
        <div className="b1attend-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) close() }}>
          <div className="b1attend-modal" role="alertdialog" aria-modal="true" aria-labelledby="del-title" aria-describedby="del-desc">
            <span className="b1attend-modal-icon"><TriangleAlert size={26} aria-hidden="true" /></span>
            <h2 id="del-title">{t('Delete your account?')}</h2>
            <p id="del-desc">
              {t('This permanently deletes {name} and its attendance records. It cannot be undone.').replace('{name}', session.name)}
            </p>
            <label className="b1attend-modal-check">
              <input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />
              <span>{t('I understand that this cannot be undone.')}</span>
            </label>
            {error && <p className="b1attend-error" role="alert">{t(errorText[error] ?? errorText.network)}</p>}
            <div className="b1attend-modal-actions">
              <button ref={cancelRef} type="button" className="b1attend-btn is-outline" onClick={close} disabled={busy}>{t('Cancel')}</button>
              <button type="button" className="b1attend-btn is-danger" onClick={confirm} disabled={!confirmed || busy}>
                <Trash2 size={15} aria-hidden="true" />{busy ? t('Deleting…') : t('Delete permanently')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
