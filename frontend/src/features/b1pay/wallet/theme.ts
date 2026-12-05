import { useSyncExternalStore } from 'react'

// Small per-device preferences for the wallet: colour theme and whether the balance is hidden.
export type PayTheme = 'dark' | 'light'
const THEME_KEY = 'bioone.b1pay.theme'
const HIDE_KEY = 'bioone.b1pay.hide-balance'
const listeners = new Set<() => void>()
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
const read = (key: string) => { try { return localStorage.getItem(key) } catch { return null } }
const write = (key: string, value: string) => { try { localStorage.setItem(key, value) } catch { /* memory only */ } listeners.forEach(fn => fn()) }

/** The wallet keeps its own theme (dark until the customer picks light in the top bar or settings). */
export const usePayTheme = (): [PayTheme, (theme: PayTheme) => void] => {
  const stored = useSyncExternalStore(subscribe, () => read(THEME_KEY))
  return [stored === 'light' ? 'light' : 'dark', theme => write(THEME_KEY, theme)]
}

export const useBalanceHidden = (): [boolean, () => void] => {
  const hidden = useSyncExternalStore(subscribe, () => read(HIDE_KEY) === '1')
  return [hidden, () => write(HIDE_KEY, hidden ? '0' : '1')]
}
