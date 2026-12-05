import { useId, useRef, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { useLanguage } from '../../app/language'

type Props = {
  label: string
  value: string
  onChange: (value: string) => void
  onBlur?: () => void
  hint?: string
  error?: string
  autoFocus?: boolean
  /** Shown on the phone keyboard's action key: "next" moves on, "done" closes the keyboard. */
  enterKeyHint?: 'next' | 'done'
}

/**
 * Four-digit PIN as four boxes over one real input. The input is type="text" with inputMode="numeric" on purpose:
 * a type="password" field asks some phone keyboards for the full alphabet, this one opens the number pad directly.
 * Digits only, at most four, masked unless the eye button is pressed.
 */
export function PinInput({ label, value, onChange, onBlur, hint, error, autoFocus, enterKeyHint = 'next' }: Props) {
  const { t } = useLanguage()
  const id = useId()
  const ref = useRef<HTMLInputElement>(null)
  const [visible, setVisible] = useState(false)
  const [focused, setFocused] = useState(false)
  const cells = [0, 1, 2, 3]
  return (
    <div className={`register-field pin-field${error ? ' has-error' : ''}`}>
      <label htmlFor={id}>{t(label)}</label>
      <div className="pin-row">
        <div className={`pin-boxes${focused ? ' is-focused' : ''}`} onClick={() => ref.current?.focus()}>
          {cells.map(i => (
            <span key={i} className={`pin-cell${value.length === i && focused ? ' is-active' : ''}${value[i] ? ' is-filled' : ''}`} aria-hidden="true">
              {value[i] ? (visible ? value[i] : '●') : ''}
            </span>
          ))}
          <input
            ref={ref} id={id} className="pin-native" value={value} autoFocus={autoFocus}
            type="text" inputMode="numeric" pattern="[0-9]*" maxLength={4} autoComplete="off" autoCorrect="off" spellCheck={false}
            enterKeyHint={enterKeyHint} aria-invalid={Boolean(error)} aria-describedby={`${id}-note`}
            onChange={e => onChange(e.target.value.replace(/\D/g, '').slice(0, 4))}
            onFocus={() => setFocused(true)} onBlur={() => { setFocused(false); onBlur?.() }}
          />
        </div>
        <button type="button" className="pin-toggle" aria-pressed={visible} aria-label={t(visible ? 'Hide password' : 'Show password')}
          onClick={() => setVisible(v => !v)}>
          {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>
      <small id={`${id}-note`} className={error ? 'field-error' : undefined} role={error ? 'alert' : undefined}>{error ? t(error) : hint ? t(hint) : ' '}</small>
    </div>
  )
}
