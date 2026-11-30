import { ClipboardCheck } from 'lucide-react'
import type { Product } from '../../shared/product'

export const product = {
  name: 'B1ID',
  path: '/b1id',
  category: 'Student attendance',
  summary: 'Class attendance for students and instructors.',
  tagline: 'Classroom attendance with biometrics.',
  description:
    'B1ID is a classroom attendance concept. Students check in for class using their palm or face, and instructors review the session roster.',
  icon: ClipboardCheck,
  status: 'Concept prototype',
  capabilities: [
    {
      title: 'Class sessions',
      text: 'The instructor opens check-in for a scheduled class.',
    },
    {
      title: 'Student check-in',
      text: 'Students who consent can verify their identity at check-in using their palm or face.',
    },
    {
      title: 'Attendance roster',
      text: 'Instructors review attendance and can record check-ins manually when needed.',
    },
  ],
  flow: [
    { title: 'Open check-in', text: 'The instructor selects a class and opens its attendance session.' },
    { title: 'Check in for class', text: 'The student confirms their identity and checks in once for that session.' },
    { title: 'Review attendance', text: 'The instructor closes check-in and reviews the final roster.' },
  ],
  signals: ['Student check-in', 'Instructor roster', 'Attendance history'],
  boundaries: ['No live attendance records', 'No university system connected', 'No templates stored'],
  boundary:
    'This site presents the B1ID attendance concept. Real student check-ins and university integrations are planned.',
} satisfies Product
