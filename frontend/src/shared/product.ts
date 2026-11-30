import type { LucideIcon } from 'lucide-react'

export type Product = {
  name: string
  path: string
  category: string
  summary: string
  tagline: string
  description: string
  icon: LucideIcon
  status: string
  capabilities: { title: string; text: string }[]
  flow: { title: string; text: string }[]
  signals: string[]
  boundaries: string[]
  boundary: string
}
