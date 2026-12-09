import { Moon, Sun } from 'lucide-react'
import { setTheme, useB1attendTheme } from './data/theme'
import { useB1attendLanguage as useLanguage } from './i18n'

/** The one light / dark switch for B1Attend pages. */
export function ThemeToggle() {
  const { t } = useLanguage()
  const theme = useB1attendTheme()
  const dark = theme === 'dark'
  return (
    <button type="button" className="b1attend-ghost b1attend-theme-toggle" aria-pressed={dark}
      aria-label={t(dark ? 'Switch to light mode' : 'Switch to dark mode')} title={t(dark ? 'Light mode' : 'Dark mode')}
      onClick={() => setTheme(dark ? 'light' : 'dark')}>
      {dark ? <Sun size={15} aria-hidden="true" /> : <Moon size={15} aria-hidden="true" />}
      {t(dark ? 'Light' : 'Dark')}
    </button>
  )
}
