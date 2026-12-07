import { useCallback } from 'react'
import { useLanguage } from '../../app/language'
import { b1payEnglish, b1payMongolian } from './mongolian'
import { pay2English, pay2Mongolian } from './mongolianPay2'

/** Same as useLanguage, but B1Pay strings come from the feature's own dictionary first. */
export function useB1payLanguage() {
  const context = useLanguage()
  const { language, t: globalT } = context
  const t = useCallback(
    (message: string) => (language === 'mn' ? pay2Mongolian[message] ?? b1payMongolian[message] ?? globalT(message) : pay2English[message] ?? b1payEnglish[message] ?? message),
    [language, globalT],
  )
  return { ...context, t }
}
