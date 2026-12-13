import { useSyncExternalStore } from 'react'

// Light / dark mode for B1Pass pages only (own localStorage key, applied as data-theme on B1Pass's own wrapper).
export type Theme = 'light' | 'dark'
const key = 'bioone.b1pass.theme'
const listeners = new Set<() => void>()
const read = (): Theme => { try { return localStorage.getItem(key) === 'dark' ? 'dark' : 'light' } catch { return 'light' } }
let theme = read()
export function setTheme(next: Theme) {
  theme = next
  try { localStorage.setItem(key, next) } catch { /* memory only */ }
  listeners.forEach(listener => listener())
}
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
export const useB1passTheme = () => useSyncExternalStore(subscribe, () => theme)
