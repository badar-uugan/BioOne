import { useState, type InputHTMLAttributes } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { useLanguage } from '../app/language'
import './password-input.css'

/** Password field with an eye button that shows or hides what was typed. Used by register and every login form. */
export function PasswordInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const { t } = useLanguage()
  const [visible, setVisible] = useState(false)
  return (
    <span className="pw-field">
      <input {...props} type={visible ? 'text' : 'password'} />
      <button type="button" className="pw-toggle" aria-pressed={visible} aria-label={t(visible ? 'Hide password' : 'Show password')}
        title={t(visible ? 'Hide password' : 'Show password')} onClick={() => setVisible(v => !v)}>
        {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
      </button>
    </span>
  )
}
