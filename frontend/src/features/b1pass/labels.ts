import { orgs, type EventItem } from './data/store'
import { categoryLabel } from './format'

export const eventOrg = (event: EventItem) => orgs.find(org => org.id === event.orgId)?.name ?? ''
export const eventCategory = (event: EventItem, tx: (en: string, mn: string) => string) => { const [en, mn] = categoryLabel[event.category]; return tx(en, mn) }
