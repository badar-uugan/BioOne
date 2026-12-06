import { useSyncExternalStore } from 'react'

// Small per-device preferences for the wallet: colour theme, background animation colour, and whether the balance is hidden.
export type PayTheme = 'dark' | 'light'
export type AuroraChoice = 'blue' | 'green' | 'red' | 'orange' | 'purple' | 'off'

/** Colour stops of each background animation, plus the swatch shown in settings. 'off' turns the animation off. */
export const AURORA: Record<Exclude<AuroraChoice, 'off'>, { stops: string[]; swatch: string; label: string }> = {
  blue: { stops: ['#0a4dff', '#2f9bff', '#12c4ff'], swatch: 'linear-gradient(135deg, #0a4dff, #2f9bff)', label: 'Blue' },
  green: { stops: ['#0a9f4a', '#2de07c', '#9be15a'], swatch: 'linear-gradient(135deg, #0a9f4a, #2de07c)', label: 'Green' },
  red: { stops: ['#ff1a1a', '#d80000', '#ff5a2a'], swatch: 'linear-gradient(135deg, #ff1a1a, #d80000)', label: 'Red' },
  orange: { stops: ['#ff6a00', '#ffb020', '#ff4d00'], swatch: 'linear-gradient(135deg, #ff6a00, #ffb020)', label: 'Orange' },
  purple: { stops: ['#7a1fd6', '#b04bff', '#5a2cff'], swatch: 'linear-gradient(135deg, #7a1fd6, #b04bff)', label: 'Purple' },
}
export const AURORA_CHOICES: AuroraChoice[] = ['blue', 'green', 'red', 'orange', 'purple', 'off']

const THEME_KEY = 'bioone.b1pay.theme'
const HIDE_KEY = 'bioone.b1pay.hide-balance'
const AURORA_KEY = 'bioone.b1pay.aurora'
const listeners = new Set<() => void>()
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
const read = (key: string) => { try { return localStorage.getItem(key) } catch { return null } }
const write = (key: string, value: string) => { try { localStorage.setItem(key, value) } catch { /* memory only */ } listeners.forEach(fn => fn()) }

/** The wallet keeps its own theme (dark until the customer picks light in the top bar or settings). */
export const usePayTheme = (): [PayTheme, (theme: PayTheme) => void] => {
  const stored = useSyncExternalStore(subscribe, () => read(THEME_KEY))
  return [stored === 'light' ? 'light' : 'dark', theme => write(THEME_KEY, theme)]
}

/** The colour of the animated background behind the wallet (blue unless the customer picks another or turns it off). */
export const useAurora = (): [AuroraChoice, (choice: AuroraChoice) => void] => {
  const stored = useSyncExternalStore(subscribe, () => read(AURORA_KEY))
  // 'violet' was the old name of purple.
  const name = stored === 'violet' ? 'purple' : stored
  const choice = AURORA_CHOICES.includes(name as AuroraChoice) ? (name as AuroraChoice) : 'blue'
  return [choice, next => write(AURORA_KEY, next)]
}

export const useBalanceHidden = (): [boolean, () => void] => {
  const hidden = useSyncExternalStore(subscribe, () => read(HIDE_KEY) === '1')
  return [hidden, () => write(HIDE_KEY, hidden ? '0' : '1')]
}

/** True on screens wide enough for the desktop layout (matches the 900px breakpoint in wallet.css). */
export const useWideScreen = (): boolean => useSyncExternalStore(
  fn => { const q = window.matchMedia('(min-width: 900px)'); q.addEventListener('change', fn); return () => q.removeEventListener('change', fn) },
  () => window.matchMedia('(min-width: 900px)').matches,
  () => true,
)
