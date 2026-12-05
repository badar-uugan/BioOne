import { Store } from 'lucide-react'
import { CATEGORY_ICON, SLUG_ICON } from './merchants'
import type { MerchantCategory } from './types'

/** Icon of a demo merchant: by its slug, else by its category. Presentation only. */
export function MerchantGlyph({ slug, category, size = 20 }: { slug?: string; category?: string | null; size?: number }) {
  const Icon = (slug && SLUG_ICON[slug]) || CATEGORY_ICON[(category ?? 'other') as MerchantCategory] || Store
  return <Icon size={size} aria-hidden="true" />
}
