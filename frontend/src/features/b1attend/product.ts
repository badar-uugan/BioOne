import { ClipboardCheck } from 'lucide-react'
import type { Product } from '../../shared/product'

export const product = {
  name: 'B1Attend',
  path: '/b1attend',
  category: 'Student attendance',
  summary: 'Class attendance with a palm or face at the classroom door.',
  tagline: 'Attendance that takes two seconds.',
  description:
    'B1Attend records class attendance with a palm or face scan at the classroom terminal. Teachers open check-in and see the roster fill in live; students see their own attendance history.',
  icon: ClipboardCheck,
  status: 'Working demo',
  capabilities: [
    {
      title: 'Classroom terminal',
      text: 'Students scan a palm or face at the door. The search covers only that class roster.',
    },
    {
      title: 'Teacher dashboard',
      text: 'Open and close check-in, correct attendance by hand and export each session.',
    },
    {
      title: 'Student dashboard',
      text: 'Classes, attendance history with the check-in method, and biometric consent status.',
    },
  ],
  flow: [
    { title: 'Teacher opens check-in', text: 'The teacher signs in and opens the session for today’s class.' },
    { title: 'Students scan at the door', text: 'The terminal finds the student among classmates and records present or late.' },
    { title: 'Teacher closes and reviews', text: 'Missing students become absent; the teacher can edit and export the report.' },
  ],
  signals: ['Palm or face check-in', 'Live roster', 'Attendance reports'],
  boundaries: ['Attendance kept in this browser (demo)', 'No university system connected', 'Face recognition simulated'],
  boundary:
    'Classes and students are fictional. Real palm recognition runs when the BioOne backend is started; attendance records are stored in the browser until the B1Attend database tables are added.',
} satisfies Product
