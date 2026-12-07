import { useCallback } from 'react'
import { useLanguage } from '../../app/language'
import { b1attendMongolian } from './mongolian'

/** Same as useLanguage, but B1Attend strings come from the feature's own dictionary first. */
export function useB1attendLanguage() {
  const context = useLanguage()
  const { language, t: globalT } = context
  const t = useCallback(
    (message: string) => (language === 'mn' ? b1attendMongolian[message] ?? globalT(message) : message),
    [language, globalT],
  )
  return { ...context, t }
}
