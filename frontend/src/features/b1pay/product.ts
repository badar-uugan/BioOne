import { Wallet } from 'lucide-react'
import type { Product } from '../../shared/product'

export const product = {
  name: 'B1Pay',
  path: '/b1pay',
  category: 'Payments',
  summary: 'Contactless checkout with a demo wallet.',
  tagline: 'Pay with your palm or face.',
  description:
    'B1Pay is designed for camera-based checkout. Try the POS with a demo wallet and confirm the amount before paying.',
  icon: Wallet,
  status: 'Concept prototype · simulated payments',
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
      text: 'A payment only proceeds after a quality check and a simulated match.',
    },
  ],
  flow: [
    { title: 'Enroll', text: 'Link a palm to a payment profile with explicit consent.' },
    { title: 'Present', text: 'The terminal frames the palm and checks capture quality.' },
    { title: 'Confirm', text: 'The amount is confirmed and the checkout completes as a simulation.' },
  ],
  signals: ['Queue time', 'Card-free counters', 'Consent-first enrollment'],
  boundaries: ['No real payment rails', 'No biometric authentication', 'No customer data stored'],
  boundary:
    'B1Pay is a product concept. The demo uses a synthetic palm and a simulated checkout. No card, bank or payment network is connected.',
} satisfies Product
