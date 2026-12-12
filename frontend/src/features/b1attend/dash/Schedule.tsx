import { useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, MapPin, UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { findTeacher, type Course } from '../data/mock'
import { useB1attendLanguage as useLanguage } from '../i18n'
import { useAttendContext } from './data'
import { GlassCard } from './ui'

const BASE = '/b1attend/dashboard'
const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const SHORT = { mn: ['Да', 'Мя', 'Лх', 'Пү', 'Ба', 'Бя', 'Ня'], en: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] }
const LONG = { mn: ['Даваа', 'Мягмар', 'Лхагва', 'Пүрэв', 'Баасан', 'Бямба', 'Ням'], en: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] }
const HOUR = 64 // px per hour in the week grid
const LENGTH_MIN = 90 // placeholder class length: the real end time is not in the data yet

/** Lecture is green; a lab or seminar is amber. The class data has no kind field, so a room named "Lab …" is a lab and everything else a lecture. */
const kindOf = (course: Course): 'lecture' | 'lab' => (/^lab\b/i.test(course.room) ? 'lab' : 'lecture')
const minutes = (time: string) => { const [h, m] = time.split(':').map(Number); return h * 60 + (m || 0) }

/** The student's weekly timetable, from the days and times of the classes they are on. */
export function Schedule() {
  const { t, language } = useLanguage()
  const { data } = useAttendContext()
  const lang = language === 'mn' ? 'mn' : 'en'
  const [offset, setOffset] = useState(0)
  const [now] = useState(() => Date.now())
  const nowDate = new Date(now)
  const todayIndex = (nowDate.getDay() + 6) % 7
  const monday = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() - todayIndex + offset * 7)
  const dates = WEEK.map((_, index) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + index))
  const [picked, setPicked] = useState(todayIndex)
  const onDay = (day: string) => data.courses.filter(course => course.days.includes(day)).sort((a, b) => a.time.localeCompare(b.time))
  const hasWeekend = onDay('Sat').length + onDay('Sun').length > 0
  const days = hasWeekend ? 7 : 5
  const all = data.courses.flatMap(course => (course.days.length ? [minutes(course.time)] : []))
  const first = all.length ? Math.max(6, Math.floor(Math.min(...all) / 60) - 1) : 8
  const last = all.length ? Math.min(23, Math.ceil((Math.max(...all) + LENGTH_MIN) / 60) + 1) : 16
  const hours = Array.from({ length: last - first + 1 }, (_, index) => first + index)
  const range = `${dates[0].getMonth() + 1}/${dates[0].getDate()} – ${dates[6].getMonth() + 1}/${dates[6].getDate()}`
  const dayCount = WEEK.slice(0, 7).map(day => onDay(day).length)
  const pickedCourses = onDay(WEEK[picked])
  const kindLabel = (kind: 'lecture' | 'lab') => t(kind === 'lab' ? 'Lab / Seminar' : 'Lecture')

  return (
    <div className="pw-stack ba-sched">
      <div className="pw-head"><h1>{t('Schedule')}</h1><p>{t('Your week, from the classes you are on.')}</p></div>

      <GlassCard className="pw-card ba-cal" aria-labelledby="cal-title">
        <div className="ba-cal-head">
          <button type="button" className="pw-round is-small" onClick={() => setOffset(offset - 1)} aria-label={t('Previous week')}><ChevronLeft size={18} aria-hidden="true" /></button>
          <div className="ba-cal-range"><h2 id="cal-title">{range}</h2><small>{monday.getFullYear()}</small></div>
          <button type="button" className="pw-round is-small" onClick={() => setOffset(offset + 1)} aria-label={t('Next week')}><ChevronRight size={18} aria-hidden="true" /></button>
          {offset !== 0 && <button type="button" className="ba-today-btn" onClick={() => { setOffset(0); setPicked(todayIndex) }}><CalendarDays size={15} aria-hidden="true" />{t('This week')}</button>}
        </div>
        <ul className="ba-legend" aria-label={t('Legend')}>
          <li className="is-lecture"><i aria-hidden="true" />{t('Lecture')}</li>
          <li className="is-lab"><i aria-hidden="true" />{t('Lab / Seminar')}</li>
        </ul>

        {/* Desktop: the week as a time grid. */}
        <div className="ba-grid-week" style={{ '--days': days, '--rows': hours.length } as React.CSSProperties}>
          <span className="ba-gw-corner" />
          {WEEK.slice(0, days).map((day, index) => (
            <span key={day} className={`ba-gw-head${offset === 0 && index === todayIndex ? ' is-today' : ''}`}><small>{LONG[lang][index]}</small><b>{dates[index].getDate()}</b></span>
          ))}
          <div className="ba-gw-hours" aria-hidden="true">{hours.map(hour => <span key={hour} style={{ height: HOUR }}>{String(hour).padStart(2, '0')}:00</span>)}</div>
          {WEEK.slice(0, days).map(day => (
            <div key={day} className="ba-gw-col" style={{ height: hours.length * HOUR }}>
              {onDay(day).map(course => {
                const kind = kindOf(course)
                const top = ((minutes(course.time) - first * 60) / 60) * HOUR
                return (
                  <Link key={course.id} to={`${BASE}/classes/${course.id}`} className={`ba-block is-${kind}`} style={{ top, height: (LENGTH_MIN / 60) * HOUR - 4 }}>
                    <b>{course.time}</b><strong>{t(course.title)}</strong><small>{t(course.room)}</small>
                  </Link>
                )
              })}
            </div>
          ))}
        </div>

        {/* Phone: a day strip and that day's classes. */}
        <div className="ba-daystrip" role="group" aria-label={t('Day')}>
          {WEEK.map((day, index) => (
            <button key={day} type="button" aria-pressed={picked === index} className={offset === 0 && index === todayIndex ? 'is-today' : undefined} onClick={() => setPicked(index)}>
              <small>{SHORT[lang][index]}</small><b>{dates[index].getDate()}</b><i className={dayCount[index] ? 'has' : undefined} aria-hidden="true" />
            </button>
          ))}
        </div>
        <div className="ba-daylist">
          <div className="pw-card-head"><h2>{LONG[lang][picked]}</h2><span className="pw-fine">{pickedCourses.length} {t('classes')}</span></div>
          {!pickedCourses.length && <p className="pw-empty">{t('No classes.')}</p>}
          <ul className="ba-dl">
            {pickedCourses.map(course => {
              const kind = kindOf(course)
              return (
                <li key={course.id}>
                  <span className="ba-dl-time"><b>{course.time}</b><small>{t('Start')}</small></span>
                  <Link to={`${BASE}/classes/${course.id}`} className={`ba-dl-card is-${kind}`}>
                    <span className="ba-dl-kind">{kindLabel(kind)}</span>
                    <strong>{t(course.title)}</strong>
                    <small><UserRound size={14} aria-hidden="true" />{findTeacher(course.teacherId)?.name}</small>
                    <small><MapPin size={14} aria-hidden="true" />{t(course.room)}</small>
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
        <p className="pw-fine">{t('Class length is shown as 90 minutes. The real end time is not set yet.')}</p>
      </GlassCard>
    </div>
  )
}
