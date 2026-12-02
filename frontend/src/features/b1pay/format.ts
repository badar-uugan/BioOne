import { useB1payLanguage } from './i18n'

export const money = (value: number) => `${value.toLocaleString('en-US')} ₮`

export function useFormat() {
  const { language } = useB1payLanguage()
  const locale = language === 'mn' ? 'mn-MN' : 'en-GB'
  return {
    time: (seconds: number) => new Date(seconds * 1000).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }),
    dateTime: (seconds: number) =>
      new Date(seconds * 1000).toLocaleString(locale, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
  }
}
