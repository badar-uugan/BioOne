// Fictional courses, instructors and students for the B1Attend attendance demo.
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
  { id: 'T-03', name: 'С. Сарангэрэл', department: 'Software engineering' },
]

/**
 * No demo students: a class starts empty and the teacher adds students who registered for B1Attend,
 * by their student ID (GET /api/b1attend/students/{id}). Kept as an empty list for the directory lookups.
 */
export const students: Student[] = []

const course = (id: string, title: string, room: string, days: string[], time: string, teacherId: string): Course =>
  ({ id, code: id.replace('-', '–'), title, room, days, time, teacherId, studentIds: [] })

// Each demo teacher teaches 2 or 3 different classes.
export const courses: Course[] = [
  course('CS-101', 'Intro to computing', 'Room 204', ['Mon', 'Wed'], '09:40', 'T-01'),
  course('CS-205', 'Data structures', 'Room 206', ['Tue', 'Thu'], '08:00', 'T-01'),
  course('AI-310', 'Computer vision', 'Lab 1', ['Fri'], '14:00', 'T-01'),
  course('MATH-110', 'Calculus I', 'Room 310', ['Mon', 'Thu'], '11:20', 'T-02'),
  course('MATH-201', 'Linear algebra', 'Room 312', ['Tue', 'Fri'], '11:20', 'T-02'),
  course('SE-220', 'Databases', 'Room 105', ['Mon', 'Thu'], '13:10', 'T-03'),
  course('SE-240', 'Web development', 'Lab 2', ['Tue'], '14:50', 'T-03'),
  course('SE-330', 'Software testing', 'Room 107', ['Wed', 'Fri'], '09:40', 'T-03'),
]

export const findCourse = (id: string | null | undefined) => courses.find(course => course.id === id)
export const findTeacher = (id: string | null | undefined) => teachers.find(teacher => teacher.id === id)
export const coursesOfTeacher = (teacherId: string) => courses.filter(course => course.teacherId === teacherId)

const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const isToday = (course: Course, now = new Date()) => course.days.includes(weekdayNames[now.getDay()])
