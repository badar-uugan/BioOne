// Universities B1Attend accepts, and the shape of each one's student ID.
// Every school numbers students differently, so the ID is checked against the chosen university.
// CONFIRMED by the team (2026-12-03): МУИС = 2-digit year + "B1NUM" + 4 digits (e.g. 24B1NUM2065);
// ХААИС = 7 digits. GUESS: the ШУТИС and СЭЗИС formats are not confirmed yet, so they only get a loose check.
// (СЭЗИС example 202012345 is the one its own site shows on the student registration check.)

export type UniversityId = 'num' | 'ufe' | 'muls' | 'must'

export type University = {
  id: UniversityId
  short: string // shown in lists and badges
  name: string
  example: string
  /** English rule shown under the field (translated in account/mongolian.ts). */
  rule: string
  confirmed: boolean
  check: (id: string) => boolean
}

const thisYear = new Date().getFullYear() % 100

/** Two-digit entry year must be plausible: from 2010 up to this year. */
const plausibleYear = (yy: string) => Number(yy) >= 10 && Number(yy) <= thisYear

/** Rejects filler like 0000, 1111111 or 1234567 that cannot be a real student number. */
function meaningful(digits: string) {
  if (/^(\d)\1+$/.test(digits)) return false
  const ascending = '01234567890123456789'
  const descending = '98765432109876543210'
  return !(digits.length >= 4 && (ascending.includes(digits) || descending.includes(digits)))
}

/** GUESS until the team confirms a school's real format: letters and digits, 6–12 long, at least 4 digits. */
const looseCode = (id: string) => /^[A-Z0-9]{6,12}$/.test(id) && (id.match(/\d/g)?.length ?? 0) >= 4 && meaningful(id.replace(/\D/g, ''))

export const universities: University[] = [
  {
    id: 'num',
    short: 'МУИС',
    name: 'Монгол Улсын Их Сургууль',
    example: '24B1NUM2065',
    rule: 'Entry year + B1NUM + 4 digits, e.g. 24B1NUM2065.',
    confirmed: true,
    check: id => {
      const match = /^(\d{2})B1NUM(\d{4})$/.exec(id)
      return Boolean(match && plausibleYear(match[1]) && meaningful(match[2]))
    },
  },
  {
    id: 'ufe',
    short: 'СЭЗИС',
    name: 'Санхүү Эдийн Засгийн Их Сургууль',
    example: '202012345',
    rule: 'Student code from your UFE card, e.g. 202012345.',
    confirmed: false,
    check: looseCode,
  },
  {
    id: 'muls',
    short: 'ХААИС',
    name: 'Хөдөө Аж Ахуйн Их Сургууль',
    example: '2412345',
    rule: 'Exactly 7 digits, e.g. 2412345.',
    confirmed: true,
    check: id => /^\d{7}$/.test(id) && meaningful(id),
  },
  {
    id: 'must',
    short: 'ШУТИС',
    name: 'Шинжлэх Ухаан Технологийн Их Сургууль',
    example: 'B241234567',
    rule: 'Student code from your MUST card (format not confirmed yet).',
    confirmed: false,
    check: looseCode,
  },
]

export const findUniversity = (id: string | null | undefined) => universities.find(u => u.id === id)

/** Upper-case and strip spaces so "24b1num 2065" becomes "24B1NUM2065". */
export const normalizeStudentId = (raw: string) => raw.replace(/[\s-]/g, '').toUpperCase()

export function isValidStudentId(universityId: string, raw: string) {
  const university = findUniversity(universityId)
  return Boolean(university && university.check(normalizeStudentId(raw)))
}
