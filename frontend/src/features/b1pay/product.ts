import { Wallet } from 'lucide-react'
import type { Product } from '../../shared/product'

export const product = {
  name: 'B1Pay',
  path: '/b1pay',
  category: 'Payments',
  summary: 'Contactless checkout with a demo wallet.',
  tagline: 'Pay with your palm and face.',
  description:
    'B1Pay is a research prototype of camera-based checkout: a palm finds the account, a face confirms it, and you approve the amount. Demo wallet, fictional money.',
  icon: Wallet,
  status: 'Research prototype · demo wallet',
  capabilities: [
    {
      title: 'Palm-first checkout',
      text: 'The customer presents an open palm at the terminal instead of a card or phone.',
    },
    {
      title: 'Consent at the counter',
      text: 'Enrollment and payment consent are separate, visible steps with a clear purpose.',
    },
    {
      title: 'Bounded confirmation',
      text: 'A payment only proceeds after quality checks, a palm match, a face match and your approval.',
    },
  ],
  flow: [
    { title: 'Enroll', text: 'Link a palm to a payment profile with explicit consent.' },
    { title: 'Present', text: 'The terminal frames the palm, then the face, and checks capture quality.' },
    { title: 'Confirm', text: 'You approve the amount and the demo wallet is debited on the server.' },
  ],
  signals: ['Queue time', 'Card-free counters', 'Consent-first enrollment'],
  boundaries: ['No real payment rails', 'No liveness detection', 'Biometric vectors only, no photos stored'],
  boundary:
    'B1Pay is a research prototype. It uses an RGB camera without liveness detection, so a printed photo could fool it. Only a demo wallet with fictional money is used: no card, bank or payment network is connected.',
} satisfies Product
