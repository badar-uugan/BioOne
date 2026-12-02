// Fictional courses and students for the B1ID attendance demo.
// Nothing here comes from a real university system.

export type Status = 'present' | 'late' | 'absent' | 'excused'
export type DisplayStatus = Status | 'waiting'
export type Method = 'palm' | 'face' | 'demo' | 'manual'

export type AttendanceRecord = {
  status: Status
  method: Method
  at: number
  edited?: boolean
}

export type Session = {
  id: string
  courseId: string
  openedAt: number
  closedAt?: number
  records: Record<string, AttendanceRecord>
}

export type Student = { id: string; name: string; program: string }

export type Course = {
  id: string
  code: string
  title: string
  room: string
  days: string[]
  time: string
  studentIds: string[]
}

/** Assumption for the demo: check-ins after this many minutes count as late. */
export const LATE_AFTER_MINUTES = 10

export const students: Student[] = [
  { id: 'S-101', name: 'Б. Номин', program: 'Computer science' },
  { id: 'S-102', name: 'Т. Тэмүүлэн', program: 'Computer science' },
  { id: 'S-103', name: 'Э. Ану', program: 'Software engineering' },
  { id: 'S-104', name: 'Г. Билгүүн', program: 'Computer science' },
  { id: 'S-105', name: 'Д. Мишээл', program: 'Applied mathematics' },
  { id: 'S-106', name: 'О. Хулан', program: 'Software engineering' },
  { id: 'S-107', name: 'Ж. Төгөлдөр', program: 'Computer science' },
  { id: 'S-108', name: 'С. Марал', program: 'Applied mathematics' },
  { id: 'S-109', name: 'Н. Анхбаяр', program: 'Software engineering' },
  { id: 'S-110', name: 'Ц. Сарнай', program: 'Computer science' },
  { id: 'S-111', name: 'Б. Энхжин', program: 'Applied mathematics' },
  { id: 'S-112', name: 'М. Ганзориг', program: 'Computer science' },
]

export const courses: Course[] = [
  {
    id: 'CS-101',
    code: 'CS–101',
    title: 'Intro to computing',
    room: 'Room 204',
    days: ['Mon', 'Wed'],
    time: '09:40',
    studentIds: students.map(student => student.id),
  },
  {
    id: 'MATH-201',
    code: 'MATH–201',
    title: 'Linear algebra',
    room: 'Room 312',
    days: ['Tue', 'Thu'],
    time: '11:20',
    studentIds: ['S-101', 'S-103', 'S-105', 'S-106', 'S-108', 'S-109', 'S-111', 'S-112', 'S-104'],
  },
  {
    id: 'AI-310',
    code: 'AI–310',
    title: 'Computer vision',
    room: 'Lab 1',
    days: ['Fri'],
    time: '14:00',
    studentIds: ['S-101', 'S-102', 'S-104', 'S-107', 'S-110', 'S-112', 'S-103', 'S-109'],
  },
]

export const findCourse = (id: string | null | undefined) => courses.find(course => course.id === id)
export const findStudent = (id: string | null | undefined) => students.find(student => student.id === id)
export const coursesFor = (studentId: string) => courses.filter(course => course.studentIds.includes(studentId))

const day = 24 * 60 * 60 * 1000

const weekdayIndex: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }

/** The most recent `count` class dates before today that match the course schedule. */
function pastClassDates(course: Course, now: number, count: number) {
  const dates: Date[] = []
  const days = course.days.map(name => weekdayIndex[name])
  const [hours, minutes] = course.time.split(':').map(Number)
  for (let back = 1; dates.length < count && back < 60; back += 1) {
    const date = new Date(now - back * day)
    if (!days.includes(date.getDay())) continue
    date.setHours(hours, minutes, 0, 0)
    dates.push(date)
  }
  return dates
}

/** Deterministic past sessions so the history and rates look lived in. */
export function seedSessions(now = Date.now()): Session[] {
  const sessions: Session[] = []
  courses.forEach((course, courseIndex) => {
    pastClassDates(course, now, 5).forEach((date, week) => {
      const openedAt = date.getTime()
      const records: Record<string, AttendanceRecord> = {}
      course.studentIds.forEach((studentId, studentIndex) => {
        const roll = (studentIndex * 7 + week * 3 + courseIndex * 5) % 13
        if (roll === 0) return // absent: no record on a closed session
        if (roll === 1) records[studentId] = { status: 'excused', method: 'manual', at: openedAt + 60_000, edited: true }
        else if (roll === 2) records[studentId] = { status: 'late', method: 'face', at: openedAt + 14 * 60_000 }
        else {
          const method: Method = roll % 4 === 0 ? 'face' : roll === 3 ? 'manual' : 'palm'
          records[studentId] = { status: 'present', method, at: openedAt + (roll % 7) * 60_000 }
        }
      })
      sessions.push({ id: `${course.id}-${openedAt}`, courseId: course.id, openedAt, closedAt: openedAt + 20 * 60_000, records })
    })
  })
  return sessions
}
