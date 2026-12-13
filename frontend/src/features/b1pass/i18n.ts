import { useCallback } from 'react'
import { useLanguage } from '../../app/language'

/** B1Pass keeps both languages next to each other in the code: tx('English', 'Монгол'). */
export function useB1passLanguage() {
  const context = useLanguage()
  const { language } = context
  const tx = useCallback((en: string, mn: string) => (language === 'mn' ? mn : en), [language])
  return { ...context, tx }
}
