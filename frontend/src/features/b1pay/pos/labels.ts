import type { Merchant, MerchantCategory } from '../data/types'

export const categoryLabel: Record<MerchantCategory, string> = {
  coffee: 'Coffee shop', grocery: 'Grocery', restaurant: 'Food service', retail: 'Retail', service: 'Services', other: 'Other',
}
/** Subtitle shown under a demo merchant. The seeded "Other" entry reads as a prompt instead of a category. */
export const merchantSubtitle = (m: Merchant) => categoryLabel[m.category]
