// Fictional courses, instructors and students for the B1Attend attendance demo.
// Nothing here comes from a real university system.

export type Status = 'present' | 'late' | 'absent' | 'excused'
export type DisplayStatus = Status | 'waiting'
export type Method = 'palm' | 'face' | 'demo' | 'manual'
export type Modality = 'palm' | 'face'
/** lecture / lab / seminar: each has its own attendance (backend class_sessions.kind). */
export type SessionKind = 'lecture' | 'lab' | 'seminar'
export const SESSION_KINDS: SessionKind[] = ['lecture', 'lab', 'seminar']
export type UniversityId = 'num' | 'ufe' | 'muls' | 'must'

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
  kind: SessionKind
  records: Record<string, AttendanceRecord>
}

/** `userId` is set for students that are real BioOne backend accounts (they can be found by real palm 1:N). */
export type Student = { id: string; name: string; program: string; enrolled: Modality[]; userId?: string; university?: string }

export type Teacher = { id: string; name: string; department: string; university: UniversityId }

export type Course = {
  id: string
  code: string
  title: string
  room: string
  days: string[]
  time: string
  teacherId: string
  university: UniversityId
  studentIds: string[]
}

/** One term = 16 weeks, counted from this Monday (autumn 2026). Demo value: a real term calendar is not on the server yet. */
export const SEMESTER_START = new Date(2026, 8, 7)
export const SEMESTER_WEEKS = 16

/** Assumption for the demo: check-ins after this many minutes count as late. */
export const LATE_AFTER_MINUTES = 10

// Every teacher and class belongs to ONE university. Schools never mix: a class only takes students of its own
// university, and a student only sees (and can request) classes of theirs. Keep ids in sync with backend/app/attend.py.
export const teachers: Teacher[] = [
  { id: 'T-01', name: 'Д. Оюунчимэг', department: 'Computer science', university: 'num' },
  { id: 'T-02', name: 'Б. Ганбат', department: 'Applied mathematics', university: 'num' },
  { id: 'T-03', name: 'С. Сарангэрэл', department: 'Software engineering', university: 'num' },
  { id: 'T-04', name: 'Н. Энхтуяа', department: 'Computer science', university: 'must' },
  { id: 'T-05', name: 'Ц. Баатар', department: 'Applied mathematics', university: 'must' },
  { id: 'T-06', name: 'Д. Сарнай', department: 'Software engineering', university: 'muls' },
  { id: 'T-07', name: 'Б. Мөнхбат', department: 'Applied mathematics', university: 'muls' },
]

/**
 * No demo students: a class starts empty and the teacher adds students who registered for B1Attend,
 * by their student ID (GET /api/b1attend/students/{id}). Kept as an empty list for the directory lookups.
 */
export const students: Student[] = []

const course = (id: string, title: string, room: string, days: string[], time: string, teacherId: string): Course =>
  ({ id, code: id.replace('-', '–'), title, room, days, time, teacherId, university: teachers.find(item => item.id === teacherId)!.university, studentIds: [] })

// Each demo teacher teaches 2 or 3 different classes.
export const courses: Course[] = [
  // МУИС
  course('CS-101', 'Intro to computing', 'Room 204', ['Mon', 'Wed'], '09:40', 'T-01'),
  course('CS-205', 'Data structures', 'Room 206', ['Tue', 'Thu'], '08:00', 'T-01'),
  course('AI-310', 'Computer vision', 'Lab 1', ['Fri'], '14:00', 'T-01'),
  course('MATH-110', 'Calculus I', 'Room 310', ['Mon', 'Thu'], '11:20', 'T-02'),
  course('MATH-201', 'Linear algebra', 'Room 312', ['Tue', 'Fri'], '11:20', 'T-02'),
  course('SE-220', 'Databases', 'Room 105', ['Mon', 'Thu'], '13:10', 'T-03'),
  course('SE-240', 'Web development', 'Lab 2', ['Tue'], '14:50', 'T-03'),
  course('SE-330', 'Software testing', 'Room 107', ['Wed', 'Fri'], '09:40', 'T-03'),
  // ШУТИС
  course('ICSI253', 'Algorithm analysis and design', 'Room 401', ['Mon', 'Wed'], '09:40', 'T-04'),
  course('ICSI262', 'Computer graphics basics', 'Lab 3', ['Tue', 'Thu'], '11:20', 'T-04'),
  course('MATH202', 'Multivariable calculus', 'Room 305', ['Mon', 'Thu'], '13:10', 'T-05'),
  course('ICSI204', 'Artificial intelligence', 'Room 402', ['Fri'], '09:40', 'T-05'),
  // ХААИС
  course('IT-120', 'Programming basics', 'Room 12', ['Tue', 'Thu'], '09:40', 'T-06'),
  course('IT-230', 'Database systems', 'Lab 5', ['Wed'], '13:10', 'T-06'),
  course('STAT-101', 'Statistics', 'Room 18', ['Mon', 'Wed'], '11:20', 'T-07'),
  course('MATH-150', 'Discrete mathematics', 'Room 20', ['Tue', 'Fri'], '08:00', 'T-07'),
]

export const findCourse = (id: string | null | undefined) => courses.find(course => course.id === id)
export const findTeacher = (id: string | null | undefined) => teachers.find(teacher => teacher.id === id)
export const coursesOfTeacher = (teacherId: string) => courses.filter(course => course.teacherId === teacherId)

const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const isToday = (course: Course, now = new Date()) => course.days.includes(weekdayNames[now.getDay()])
