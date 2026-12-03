// Fictional courses, instructors and students for the B1ID attendance demo.
// Nothing here comes from a real university system.

export type Status = 'present' | 'late' | 'absent' | 'excused'
export type DisplayStatus = Status | 'waiting'
export type Method = 'palm' | 'face' | 'demo' | 'manual'
export type Modality = 'palm' | 'face'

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

/** `userId` is set for students that are real BioOne backend accounts (they can be found by real palm 1:N). */
export type Student = { id: string; name: string; program: string; enrolled: Modality[]; userId?: string; university?: string }

export type Teacher = { id: string; name: string; department: string }

export type Course = {
  id: string
  code: string
  title: string
  room: string
  days: string[]
  time: string
  teacherId: string
  studentIds: string[]
}

/** Assumption for the demo: check-ins after this many minutes count as late. */
export const LATE_AFTER_MINUTES = 10

export const teachers: Teacher[] = [
  { id: 'T-01', name: 'Д. Оюунчимэг', department: 'Computer science' },
  { id: 'T-02', name: 'Б. Ганбат', department: 'Applied mathematics' },
]

// GUESS: which demo students have palm / face templates. Only drives the roster badges.
export const students: Student[] = [
  { id: '23B1NUM1047', name: 'Б. Номин', program: 'Computer science', enrolled: ['palm', 'face'] },
  { id: '23B1NUM1162', name: 'Т. Тэмүүлэн', program: 'Computer science', enrolled: ['palm'] },
  { id: '22B1NUM0893', name: 'Э. Ану', program: 'Software engineering', enrolled: ['face'] },
  { id: '23B1NUM1205', name: 'Г. Билгүүн', program: 'Computer science', enrolled: ['palm', 'face'] },
  { id: '24B1NUM2118', name: 'Д. Мишээл', program: 'Applied mathematics', enrolled: ['palm'] },
  { id: '22B1NUM0951', name: 'О. Хулан', program: 'Software engineering', enrolled: [] },
  { id: '23B1NUM1288', name: 'Ж. Төгөлдөр', program: 'Computer science', enrolled: ['palm', 'face'] },
  { id: '24B1NUM2140', name: 'С. Марал', program: 'Applied mathematics', enrolled: ['face'] },
  { id: '22B1NUM0977', name: 'Н. Анхбаяр', program: 'Software engineering', enrolled: ['palm'] },
  { id: '23B1NUM1316', name: 'Ц. Сарнай', program: 'Computer science', enrolled: ['palm', 'face'] },
  { id: '24B1NUM2193', name: 'Б. Энхжин', program: 'Applied mathematics', enrolled: [] },
  { id: '23B1NUM1342', name: 'М. Ганзориг', program: 'Computer science', enrolled: ['palm'] },
]

export const courses: Course[] = [
  {
    id: 'CS-101',
    code: 'CS–101',
    title: 'Intro to computing',
    room: 'Room 204',
    days: ['Mon', 'Wed'],
    time: '09:40',
    teacherId: 'T-01',
    studentIds: students.map(student => student.id),
  },
  {
    id: 'MATH-201',
    code: 'MATH–201',
    title: 'Linear algebra',
    room: 'Room 312',
    days: ['Tue', 'Thu'],
    time: '11:20',
    teacherId: 'T-02',
    studentIds: ['23B1NUM1047', '22B1NUM0893', '24B1NUM2118', '22B1NUM0951', '24B1NUM2140', '22B1NUM0977', '24B1NUM2193', '23B1NUM1342', '23B1NUM1205'],
  },
  {
    id: 'AI-310',
    code: 'AI–310',
    title: 'Computer vision',
    room: 'Lab 1',
    days: ['Fri'],
    time: '14:00',
    teacherId: 'T-01',
    studentIds: ['23B1NUM1047', '23B1NUM1162', '23B1NUM1205', '23B1NUM1288', '23B1NUM1316', '23B1NUM1342', '22B1NUM0893', '22B1NUM0977'],
  },
]

/** GUESS: a real (backend) student who signs in to B1ID joins these demo classes. */
export const DEFAULT_LINKED_COURSES = ['CS-101', 'AI-310']

export const findCourse = (id: string | null | undefined) => courses.find(course => course.id === id)
export const findTeacher = (id: string | null | undefined) => teachers.find(teacher => teacher.id === id)
export const coursesOfTeacher = (teacherId: string) => courses.filter(course => course.teacherId === teacherId)

const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const isToday = (course: Course, now = new Date()) => course.days.includes(weekdayNames[now.getDay()])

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
