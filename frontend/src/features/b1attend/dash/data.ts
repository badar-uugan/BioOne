import { useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import type { B1attendSession } from '../data/auth'
import { isToday, type AttendanceRecord, type Course, type DisplayStatus, type Session } from '../data/mock'
import { coursesOfStudent, joinedAt, openSessionFor, sessionsFor, statusOf, wasHeld, useBackendError, useExcuses, useMyAttendance, useSessions } from '../data/store'

export type LogRow = { session: Session; course: Course; status: DisplayStatus; record?: AttendanceRecord; at: number }
export type ClassRow = { course: Course; rate: { attended: number; total: number; rate: number } | null; open?: Session; today: boolean }

/** The signed-in student's own numbers, worked out once for every page of the dashboard. Nothing here is invented. */
export function useAttendData(session: B1attendSession) {
  const sessions = useSessions()
  useExcuses() // approved excuses change statuses
  useMyAttendance({ name: session.name, enrolled: session.enrolled })
  const offline = useBackendError()
  const studentId = session.studentId ?? ''
  const courses = coursesOfStudent(studentId)
  const [now] = useState(() => Date.now())
  /** A class counts only when it is finished and the student has a record for it, or was on the roster while it ran.
      A class that has not happened yet, or ran before the student joined, is never counted as missed. */
  const counts = { present: 0, late: 0, absent: 0, excused: 0 }
  const log: LogRow[] = []
  const perCourse = new Map<string, { attended: number; total: number }>()
  courses.forEach(course => {
    const joined = joinedAt(course.id, studentId)
    sessionsFor(sessions, course.id).forEach(item => {
      const record = item.records[studentId]
      const status = statusOf(item, studentId)
      if (status === 'waiting') return
      if (!record && !(wasHeld(item) && item.closedAt && item.openedAt <= now && item.closedAt >= joined)) return
      log.push({ session: item, course, status, record, at: record?.at ?? item.closedAt ?? item.openedAt })
      if (!wasHeld(item)) return
      counts[status] += 1
      const entry = perCourse.get(course.id) ?? { attended: 0, total: 0 }
      entry.total += 1
      if (status === 'present' || status === 'late') entry.attended += 1
      perCourse.set(course.id, entry)
    })
  })
  const classes: ClassRow[] = courses.map(course => {
    const entry = perCourse.get(course.id)
    return { course, rate: entry ? { ...entry, rate: Math.round((entry.attended / entry.total) * 100) } : null, open: openSessionFor(sessions, course.id), today: isToday(course) }
  })
  log.sort((a, b) => b.at - a.at)
  const held = counts.present + counts.late + counts.absent + counts.excused
  const attended = counts.present + counts.late
  const rate = held ? Math.round((attended / held) * 1000) / 10 : null
  return { sessions, studentId, courses, classes, log, counts, held, attended, rate, offline }
}

export type AttendData = ReturnType<typeof useAttendData>
export type AttendContext = { session: B1attendSession; data: AttendData }
export const useAttendContext = () => useOutletContext<AttendContext>()

/** This week, Monday to Sunday: the share of held classes attended on each day, or null when nothing was held that day. */
export function weekBars(log: LogRow[], now = Date.now()) {
  const d = new Date(now)
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)).getTime()
  const DAY = 86_400_000
  return Array.from({ length: 7 }, (_, index) => {
    const from = monday + index * DAY
    const day = log.filter(row => row.session.closedAt && row.session.openedAt >= from && row.session.openedAt < from + DAY)
    const attended = day.filter(row => row.status === 'present' || row.status === 'late').length
    return { index, today: now >= from && now < from + DAY, held: day.length, rate: day.length ? Math.round((attended / day.length) * 100) : null }
  })
}
