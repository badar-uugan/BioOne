import { useCallback } from 'react'
import { useLanguage } from '../../app/language'
import { mnDate } from '../../shared/mnDate'
import type { Category, Level, PassStatus, Reason } from './data/store'

export const money = (amount: number) => `${amount.toLocaleString('en-US')} ₮`

/** Dates in Ulaanbaatar time, in the visitor's language. */
export function useWhen() {
  const { language } = useLanguage()
  const locale = language === 'mn' ? 'mn-MN' : 'en-GB'
  const zone = 'Asia/Ulaanbaatar'
  const date = useCallback((ms: number) => language === 'mn'
    ? mnDate(ms, { zone })
    : new Date(ms).toLocaleDateString(locale, { timeZone: zone, day: 'numeric', month: 'short', year: 'numeric' }), [language, locale])
  const time = useCallback((ms: number) => new Date(ms).toLocaleTimeString(locale, { timeZone: zone, hour: '2-digit', minute: '2-digit', hour12: false }), [locale])
  const both = useCallback((ms: number) => `${date(ms)} · ${time(ms)}`, [date, time])
  /** An event that is already running shows until when it stays open, not a start date in the past. */
  const span = useCallback((start: number, end: number) => {
    const now = Date.now()
    if (start > now || end < now) return both(start)
    return language === 'mn' ? `${date(end)} хүртэл нээлттэй` : `Open until ${date(end)}`
  }, [both, date, language])
  return { date, time, both, span }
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

// The demo catalogue is stored in English (migration 0011); Mongolian mode shows these names instead.
const CATALOG_MN: Record<string, string> = {
  'Basketball league game': 'Сагсан бөмбөгийн лигийн тоглолт', 'UG Sport membership': 'UG Sport гишүүнчлэл', 'Evening film': 'Оройн кино',
  'CS2 tournament': 'CS2 тэмцээн', 'Library student pass': 'Номын сангийн оюутны пасс',
  'A top-league basketball game with a seat number on your pass. Walk in with your palm.': 'Дээд лигийн сагсан бөмбөгийн тоглолт, суудлын дугаар пасс дээр. Алгаараа нэвтэрнэ.',
  'Fitness, pool and monthly membership. The door checks your palm and the membership.': 'Фитнесс, усан бассейн, сарын гишүүнчлэл. Хаалга алга болон гишүүнчлэлийг шалгана.',
  'Film, time and seat number on one pass. No paper ticket.': 'Кино, цаг, суудлын дугаар нэг пасс дээр. Цаасан тасалбар хэрэггүй.',
  'A festival weekend. One day or the full festival, with a VIP area.': 'Наадмын амралтын өдрүүд. Нэг өдрийн эсвэл бүтэн наадмын пасс, VIP бүстэй.',
  'A CS2 tournament: spectator and VIP tickets entered by palm or face.': 'CS2 тэмцээн: үзэгч болон VIP тасалбараар алга эсвэл нүүрээр нэвтэрнэ.',
  'A digital student card and library access for a term.': 'Нэг улирлын дижитал оюутны үнэмлэх, номын сангийн эрх.',
  'General seat': 'Ерөнхий суудал', 'VIP seat': 'VIP суудал', 'Monthly Membership': 'Сарын гишүүнчлэл', 'Premium Membership': 'Премиум гишүүнчлэл',
  'Standard seat': 'Энгийн суудал', 'One Day Pass': 'Нэг өдрийн пасс', 'Full Festival Pass': 'Бүтэн наадмын пасс', Spectator: 'Үзэгч', 'Student Pass': 'Оюутны пасс',
}

/** Event titles, descriptions and pass type names in the visitor's language. */
export function useCatalog() {
  const { language } = useLanguage()
  return useCallback((text: string | undefined) => (language === 'mn' ? CATALOG_MN[text ?? ''] ?? text ?? '' : text ?? ''), [language])
}
