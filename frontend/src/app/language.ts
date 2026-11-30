import { createContext, useContext } from 'react'

export type Language = 'mn' | 'en'

export const LanguageContext = createContext<{
  language: Language
  setLanguage: (value: Language) => void
  t: (message: string) => string
} | null>(null)

export function useLanguage() {
  const context = useContext(LanguageContext)
  if (!context) throw new Error('Language provider missing')
  return context
}
