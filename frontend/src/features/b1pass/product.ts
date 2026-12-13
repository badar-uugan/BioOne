import { TicketCheck } from 'lucide-react'
import type { Product } from '../../shared/product'

export const product = {
  name: 'B1Pass',
  path: '/b1pass',
  category: 'Tickets and memberships',
  summary: 'Event tickets and memberships you enter with a palm or face.',
  tagline: 'Your identity is your ticket.',
  description: 'B1Pass turns tickets and memberships into passes tied to you. Buy with B1Pay, then walk in: the gate checks your palm and face and the pass, no QR code or card.',
  icon: TicketCheck,
  status: 'Working demo',
  capabilities: [],
  flow: [],
  signals: ['Pay with B1Pay', 'Palm and face entry', 'Organizer dashboard'],
  boundaries: ['Demo data kept in this browser', 'Fictional events and organizers', 'Recognition at the gate simulated'],
  boundary: 'Events, organizers and money are fictional. Passes are real purchases from your B1Pay wallet; the gate reads a real palm or face.',
} satisfies Product
