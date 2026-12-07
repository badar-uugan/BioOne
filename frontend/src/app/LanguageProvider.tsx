import { useEffect, useState, type ReactNode } from 'react'
import { LanguageContext, type Language } from './language'
import { mongolian } from './mongolian'
import { accountMongolian } from '../features/account/mongolian'
import { programMongolian } from '../features/account/programs'

const storageKey = 'bioone.language'
const english = (message: string) => message
const translate = (message: string) => mongolian[message] ?? accountMongolian[message] ?? programMongolian[message] ?? message

function initialLanguage(): Language {
  try {
    return localStorage.getItem(storageKey) === 'en' ? 'en' : 'mn'
  } catch {
    return 'mn'
  }
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>(initialLanguage)
  const t = language === 'mn' ? translate : english

  useEffect(() => {
    document.documentElement.lang = language
    document.querySelector('meta[name="description"]')?.setAttribute('content', t('Explore B1Pay and B1Attend, BioOne’s payment and digital identity concepts for RGB palmprint and face recognition.'))
    try {
      localStorage.setItem(storageKey, language)
    } catch {
      // The selection still works for this session when storage is unavailable.
    }
  }, [language, t])

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  )
}
