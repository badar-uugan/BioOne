import { useEffect, useState } from 'react'
import { Delete } from 'lucide-react'
import { useB1payLanguage } from '../i18n'

export const PIN_LENGTH = 4

/** The 4-digit wallet PIN on the terminal. It is only sent to the server, which checks the hash and counts wrong tries. */
export function PinPad({ error, busy, onSubmit }: { error?: string; busy?: boolean; onSubmit: (pin: string) => void }) {
  const { t } = useB1payLanguage()
  const [pin, setPin] = useState('')
  useEffect(() => { if (pin.length === PIN_LENGTH && !busy) onSubmit(pin) }, [pin, busy, onSubmit])
  // A wrong PIN remounts this component (key on the parent), so the dots start empty again.
  const press = (key: string) => setPin(prev => (key === 'del' ? prev.slice(0, -1) : prev.length < PIN_LENGTH ? prev + key : prev))
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (busy || event.metaKey || event.ctrlKey || event.altKey) return
      if (/^\d$/.test(event.key)) press(event.key)
      else if (event.key === 'Backspace') press('del')
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  return (
    <div className="pt-pin">
      <div className="pt-pin-dots" role="img" aria-label={`${pin.length} / ${PIN_LENGTH}`}>
        {Array.from({ length: PIN_LENGTH }, (_, i) => <span key={i} className={i < pin.length ? 'is-on' : undefined} />)}
      </div>
      <p className={error ? 'pt-pin-error' : 'pt-muted'} role={error ? 'alert' : undefined}>{error ?? t('This payment needs your PIN.')}</p>
      <div className="pt-keys pt-keys-pin">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(k => <button key={k} type="button" disabled={busy} onClick={() => press(k)}>{k}</button>)}
        <span aria-hidden="true" />
        <button type="button" disabled={busy} onClick={() => press('0')}>0</button>
        <button type="button" disabled={busy} onClick={() => press('del')} aria-label={t('Delete last digit')}><Delete size={20} /></button>
      </div>
    </div>
  )
}
