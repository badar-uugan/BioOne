import { useSyncExternalStore } from 'react'

// Light / dark mode for B1Attend pages ONLY. The choice is kept in localStorage and applied as
// data-theme on B1Attend's own page wrapper, so the rest of the site and B1Pay are never touched.
export type Theme = 'light' | 'dark'
const key = 'bioone.b1attend.theme'
const listeners = new Set<() => void>()

function read(): Theme {
  try { return localStorage.getItem(key) === 'dark' ? 'dark' : 'light' } catch { return 'light' }
}
let theme = read()

export function setTheme(next: Theme) {
  theme = next
  try { localStorage.setItem(key, next) } catch { /* memory only */ }
  listeners.forEach(listener => listener())
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', event => {
    if (event.key === key) { theme = read(); listeners.forEach(listener => listener()) }
  })
}

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
export const useB1attendTheme = () => useSyncExternalStore(subscribe, () => theme)
