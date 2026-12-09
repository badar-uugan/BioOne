import { useLanguage } from '../../app/language'
import type { DisplayStatus } from './data/mock'

export const statusLabels: Record<DisplayStatus, string> = {
  present: 'Present',
  late: 'Late',
  absent: 'Absent',
  excused: 'Excused',
  waiting: 'Waiting',
}

export const kindLabels: Record<'lecture' | 'lab' | 'seminar', string> = { lecture: 'Lecture', lab: 'Lab', seminar: 'Seminar' }

const mnWeekdays = ['Ням', 'Даваа', 'Мягмар', 'Лхагва', 'Пүрэв', 'Баасан', 'Бямба']

export function useFormat() {
  const { language } = useLanguage()
  return {
    // 24-hour clock in both languages; browsers often lack full mn-MN locale data.
    time: (ms: number) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
    date: (ms: number) => {
      const date = new Date(ms)
      return language === 'mn'
        ? `${date.getMonth() + 1}-р сарын ${date.getDate()}, ${mnWeekdays[date.getDay()]}`
        : date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
    },
  }
}

export const initials = (name: string) =>
  name
    .split(/[\s.]+/)
    .filter(Boolean)
    .map(part => part[0])
    .join('')
    .slice(0, 2)
