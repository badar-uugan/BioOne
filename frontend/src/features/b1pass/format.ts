import { useCallback } from 'react'
import { useLanguage } from '../../app/language'
import type { Category, Level, PassStatus, Reason } from './data/store'

export const money = (amount: number) => `${amount.toLocaleString('en-US')} ₮`

/** Dates in Ulaanbaatar time, in the visitor's language. */
export function useWhen() {
  const { language } = useLanguage()
  const locale = language === 'mn' ? 'mn-MN' : 'en-GB'
  const zone = 'Asia/Ulaanbaatar'
  const date = useCallback((ms: number) => new Date(ms).toLocaleDateString(locale, { timeZone: zone, day: 'numeric', month: 'short', year: 'numeric' }), [locale])
  const time = useCallback((ms: number) => new Date(ms).toLocaleTimeString(locale, { timeZone: zone, hour: '2-digit', minute: '2-digit', hour12: false }), [locale])
  return { date, time, both: (ms: number) => `${date(ms)} · ${time(ms)}` }
}

export const categoryLabel: Record<Category, [string, string]> = { esports: ['E-sports', 'Э-спорт'], concert: ['Festival', 'Наадам'], fitness: ['Fitness', 'Фитнесс'], sports: ['Sports', 'Спорт'], cinema: ['Cinema', 'Кино'], library: ['Library', 'Номын сан'] }
export const levelLabel: Record<Level, [string, string]> = { general: ['General', 'Ерөнхий'], vip: ['VIP', 'VIP'], membership: ['Membership', 'Гишүүнчлэл'] }
export const statusLabel: Record<PassStatus, [string, string]> = {
  active: ['Active', 'Идэвхтэй'], upcoming: ['Upcoming', 'Удахгүй'], used: ['Used', 'Ашиглагдсан'], expired: ['Expired', 'Хугацаа дууссан'], cancelled: ['Cancelled', 'Цуцлагдсан'],
}
export const reasonLabel: Record<Reason, [string, string]> = {
  unknown: ['Unknown user', 'Танигдаагүй хэрэглэгч'], face: ['Face verification failed', 'Нүүр баталгаажаагүй'], no_pass: ['No pass for this event', 'Энэ арга хэмжээний тасалбар алга'],
  used: ['Ticket already used', 'Тасалбар ашиглагдсан'], expired: ['Pass expired', 'Хугацаа дууссан'], wrong_gate: ['Wrong gate', 'Буруу хаалга'],
  cancelled: ['Pass cancelled', 'Тасалбар цуцлагдсан'], upcoming: ['Not valid yet', 'Хараахан хүчинтэй биш'],
}
