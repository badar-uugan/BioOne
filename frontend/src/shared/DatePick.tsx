import { useContext } from 'react'
import { CalendarDate, parseDate } from '@internationalized/date'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import {
  Button, Calendar, CalendarCell, CalendarGrid, CalendarGridBody, CalendarGridHeader, CalendarHeaderCell, CalendarStateContext,
  DateInput, DatePicker, DateSegment, Dialog, Group, I18nProvider, Label, Popover, Text,
} from 'react-aria-components'
import './date-picker.css'

type Props = {
  label: string
  /** ISO date `YYYY-MM-DD`, or '' when empty. */
  value: string
  onChange: (value: string) => void
  /** Earliest and latest pickable year (the latest is also capped at today). */
  minYear?: number
  locale?: string
  error?: string
  hint?: string
  onBlur?: () => void
  /** Dark theme (account pages). */
  dark?: boolean
  /** Accent colour of the focused part and the selected day. */
  accent?: string
}

const readDate = (value: string): CalendarDate | null => { try { return value ? parseDate(value) : null } catch { return null } }
const today = () => { const d = new Date(); return new CalendarDate(d.getFullYear(), d.getMonth() + 1, d.getDate()) }

/** Month and year dropdowns between the arrows: picking a birth year by paging back month by month would take a hundred clicks. */
function Header({ minYear, locale }: { minYear: number; locale: string }) {
  const state = useContext(CalendarStateContext)
  if (!state) return null
  const focused = state.focusedDate
  const now = today()
  const months = Array.from({ length: 12 }, (_, index) => new Intl.DateTimeFormat(locale, { month: 'long' }).format(new Date(2000, index, 1)))
  const years = Array.from({ length: now.year - minYear + 1 }, (_, index) => now.year - index)
  return (
    <header className="dp-head">
      <Button slot="previous" className="dp-nav" aria-label="Previous month"><ChevronLeft size={16} aria-hidden="true" /></Button>
      <div className="dp-selects">
        <select aria-label="Month" value={focused.month} onChange={event => state.setFocusedDate(focused.set({ month: Number(event.target.value) }))}>
          {months.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
        </select>
        <select aria-label="Year" value={focused.year} onChange={event => state.setFocusedDate(focused.set({ year: Number(event.target.value) }))}>
          {years.map(year => <option key={year} value={year}>{year}</option>)}
        </select>
      </div>
      <Button slot="next" className="dp-nav" aria-label="Next month"><ChevronRight size={16} aria-hidden="true" /></Button>
    </header>
  )
}

/** A popover calendar date field (segments you can type into, plus a calendar), built on React Aria like shadcn's date picker. */
export function DatePick({ label, value, onChange, minYear = 1900, locale = 'en-US', error, hint, onBlur, dark = false, accent }: Props) {
  const parsed = readDate(value)
  return (
    <I18nProvider locale={locale}>
      <DatePicker
        className={`dp${error ? ' has-error' : ''}${dark ? ' dp-dark' : ''}`} style={accent ? ({ '--dp-accent': accent } as React.CSSProperties) : undefined} value={parsed} onChange={next => onChange(next ? next.toString() : '')} onBlur={onBlur}
        minValue={new CalendarDate(minYear, 1, 1)} maxValue={today()} granularity="day" isInvalid={Boolean(error)}
      >
        <Label className="dp-label">{label}</Label>
        <Group className="dp-field">
          <CalendarDays size={18} aria-hidden="true" className="dp-icon" />
          <DateInput className="dp-input">{segment => <DateSegment segment={segment} className="dp-seg" />}</DateInput>
          <Button className="dp-open" aria-label="Open calendar"><ChevronRight size={16} aria-hidden="true" className="dp-chevron" /></Button>
        </Group>
        {error ? <Text slot="errorMessage" className="dp-error" role="alert">{error}</Text> : hint && <Text slot="description" className="dp-hint">{hint}</Text>}
        <Popover className={`dp-popover${dark ? ' dp-dark' : ''}`} style={accent ? ({ '--dp-accent': accent } as React.CSSProperties) : undefined} placement="bottom start" offset={8}>
          <Dialog className="dp-dialog">
            <Calendar className="dp-cal" defaultFocusedValue={parsed ?? new CalendarDate(today().year - 25, 1, 1)}>
              <Header minYear={minYear} locale={locale} />
              <CalendarGrid className="dp-grid">
                <CalendarGridHeader>{day => <CalendarHeaderCell className="dp-dow">{day}</CalendarHeaderCell>}</CalendarGridHeader>
                <CalendarGridBody>{date => <CalendarCell date={date} className="dp-cell" />}</CalendarGridBody>
              </CalendarGrid>
            </Calendar>
          </Dialog>
        </Popover>
      </DatePicker>
    </I18nProvider>
  )
}
