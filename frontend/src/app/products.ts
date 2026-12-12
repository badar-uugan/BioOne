import { HeartPulse, ScanLine } from 'lucide-react'
import * as B1Pay from '../features/b1pay/route'
import * as B1Attend from '../features/b1attend/route'

const features = [B1Pay, B1Attend]

export const products = features.map(({ product }) => product)
export const productRoutes = features.map(({ route }) => route)

export const activeProducts = [B1Pay.product, B1Attend.product]
export const futureProducts = [
  { name: 'B1Pass', category: 'Physical access', summary: 'Open doors and gates with your palm or face.', status: 'Coming soon', icon: ScanLine, tone: 'yellow' },
  { name: 'B1Care', category: 'Patient check-in', summary: 'Check in at a clinic without paperwork.', status: 'Very soon', icon: HeartPulse, tone: 'red' },
] as const
