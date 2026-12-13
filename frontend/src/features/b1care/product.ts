import { HeartPulse } from 'lucide-react'
import type { Product } from '../../shared/product'

export const product = {
  name: 'B1Care',
  path: '/b1care',
  category: 'Clinic check-in and records',
  summary: 'Book a visit and check in at the clinic with your palm and face. No paperwork.',
  tagline: 'Your Identity. Connected Healthcare.',
  description: 'B1Care connects booking, check-in, the doctor’s queue and your visit history. The biometric only confirms who you are; it never diagnoses and it never opens your records by itself.',
  icon: HeartPulse,
  status: 'Working demo',
  capabilities: [],
  flow: [],
  signals: ['Book online', 'Palm and face check-in', 'Live doctor queue'],
  boundaries: ['Fictional clinic, doctors and patients', 'No AI diagnosis or prescriptions', 'Not a medical device'],
  boundary: 'The clinic, doctors and every medical record are fictional demo data. B1Care uses biometrics only to confirm identity; nothing here is medical advice.',
} satisfies Product
