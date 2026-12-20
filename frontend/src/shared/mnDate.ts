// Browsers ship no Mongolian month or weekday names: 'mn-MN' silently falls back to English ("Dec 13", "M T W").
// Mongolian dates are therefore written as numbers (2026.12.13) with the usual short weekday names.
const WEEKDAY: Record<string, string> = { Mon: 'Да', Tue: 'Мя', Wed: 'Лх', Thu: 'Пү', Fri: 'Ба', Sat: 'Бя', Sun: 'Ня' }

/** 2026.12.13, or 12.13 without the year, optionally prefixed with the weekday ("Пү, 2026.12.13"). */
export function mnDate(ms: number, { zone, year = true, weekday = false }: { zone?: string; year?: boolean; weekday?: boolean } = {}): string {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' })
    .formatToParts(new Date(ms)).map(part => [part.type, part.value]))
  const day = year ? `${parts.year}.${parts.month}.${parts.day}` : `${parts.month}.${parts.day}`
  return weekday ? `${WEEKDAY[parts.weekday]}, ${day}` : day
}

/** Short Mongolian weekday name ("Да") for a date. */
export const mnWeekday = (ms: number, zone?: string) =>
  WEEKDAY[new Intl.DateTimeFormat('en-US', { timeZone: zone, weekday: 'short' }).format(new Date(ms))]
