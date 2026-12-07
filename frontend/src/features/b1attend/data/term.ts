import { SEMESTER_START, SEMESTER_WEEKS } from './mock'

// Weeks shown by the teacher's date picker and the student's table. Both build the SAME list from the same sessions,
// so a session sits in the same column on both sides. Nothing here limits which dates can be used: the list starts
// as the 16 weeks of the term and grows to cover today, every recorded session and any date the teacher picks, so a
// class held on 26 December (or any other day, in or out of the term) always has a column.
const DAY_MS = 24 * 60 * 60 * 1000
const MAX_WEEKS = 80 // keeps the table readable if someone records a date years away

export type Term = { weeks: Date[]; keys: string[] }

/** Local calendar date as `YYYY-MM-DD`. */
export const dateKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Monday (local) of the calendar week that holds this moment. */
export function mondayOf(ms: number) {
  const d = new Date(ms)
  const offset = (d.getDay() + 6) % 7
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - offset)
}

/** The week a moment belongs to, as its Monday's `YYYY-MM-DD` (the identity of a week everywhere). */
export const weekKeyOf = (ms: number) => dateKey(mondayOf(ms))

/** Whole calendar days between two local dates (DST-safe). */
const daysBetween = (a: Date, b: Date) => Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / DAY_MS)

/** The weeks to show: the 16-week term, widened to include today, the given moments (sessions, picked dates). */
export function buildTerm(moments: number[], now: number = Date.now()): Term {
  let first = mondayOf(SEMESTER_START.getTime())
  let last = new Date(first.getFullYear(), first.getMonth(), first.getDate() + (SEMESTER_WEEKS - 1) * 7)
  for (const ms of [now, ...moments]) {
    const m = mondayOf(ms)
    if (m < first) first = m
    if (m > last) last = m
  }
  const count = Math.min(MAX_WEEKS, Math.round(daysBetween(first, last) / 7) + 1)
  const weeks = Array.from({ length: count }, (_, index) => new Date(first.getFullYear(), first.getMonth(), first.getDate() + index * 7))
  return { weeks, keys: weeks.map(dateKey) }
}

/** Months over weeks: `2026.09` spanning 4 weeks, and so on. */
export function monthGroups(term: Term, language: string) {
  const months: { key: string; label: string; span: number }[] = []
  term.weeks.forEach(week => {
    const key = `${week.getFullYear()}.${String(week.getMonth() + 1).padStart(2, '0')}`
    const last = months[months.length - 1]
    if (last?.key === key) last.span += 1
    else months.push({ key, label: language === 'mn' ? `${key} сар` : key, span: 1 })
  })
  return months
}

/** The session that counts for a type in a week: the latest one opened that week (same rule on both sides). */
export function sessionInWeek<T extends { openedAt: number; kind: string }>(sessions: T[], kind: string, weekKey: string): T | undefined {
  return sessions.filter(item => item.kind === kind && weekKeyOf(item.openedAt) === weekKey).sort((a, b) => b.openedAt - a.openedAt)[0]
}
