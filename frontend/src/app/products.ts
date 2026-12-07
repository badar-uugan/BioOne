import { HeartPulse, ScanLine, Timer } from 'lucide-react'
import * as B1Pay from '../features/b1pay/route'
import * as B1Attend from '../features/b1attend/route'

const features = [B1Pay, B1Attend]

export const products = features.map(({ product }) => product)
export const productRoutes = features.map(({ route }) => route)

export const activeProducts = [B1Pay.product, B1Attend.product]
export const futureProducts = [
  { name: 'B1Health', category: 'Patient check-in', icon: HeartPulse, tone: 'coral' },
  { name: 'B1Access', category: 'Physical access', icon: ScanLine, tone: 'sky' },
  { name: 'B1Time', category: 'Employee time tracking', icon: Timer, tone: 'amber' },
] as const
