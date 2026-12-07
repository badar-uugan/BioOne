// The demo POS merchant: chosen once, remembered in localStorage, shown in the terminal header.
// Demo merchants are fictional (served by the API, not integrations). Only the chosen id is stored here.
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { Coffee, Package, ShoppingBag, ShoppingBasket, Utensils, Wrench, Store, type LucideIcon } from 'lucide-react'
import { pay } from './pay'
import type { Merchant, MerchantCategory, MerchantChoice, PosConfig } from './types'

const KEY = 'bioone.b1pay.pos.merchant.v1'
type Stored = { id: string }

const listeners = new Set<() => void>()
const read = (): string => { try { return localStorage.getItem(KEY) ?? '' } catch { return '' } }
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
function store(value: Stored | null) {
  try { if (value) localStorage.setItem(KEY, JSON.stringify(value)); else localStorage.removeItem(KEY) } catch { /* memory only */ }
  listeners.forEach(fn => fn())
}

export const CATEGORY_ICON: Record<MerchantCategory, LucideIcon> = {
  coffee: Coffee, grocery: ShoppingBasket, restaurant: Utensils, retail: ShoppingBag, service: Wrench, other: Package,
}
export const SLUG_ICON: Record<string, LucideIcon> = { 'campus-cafe': Coffee, cu: Store, gs25: ShoppingBasket, 'department-store': ShoppingBag, restaurant: Utensils, other: Package }
export function usePosMerchants() {
  const raw = useSyncExternalStore(subscribe, read)
  const [config, setConfig] = useState<PosConfig | null>(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    let alive = true
    pay.config().then(c => { if (alive) setConfig(c) }, () => { if (alive) setError(true) })
    return () => { alive = false }
  }, [])
  let stored: Stored | null = null
  try { stored = raw ? (JSON.parse(raw) as Stored) : null } catch { stored = null }
  const merchant: Merchant | null = config?.merchants.find(m => m.id === stored?.id) ?? null
  // A stored id the server no longer lists (merchant removed) falls back to the chooser instead of a broken terminal.
  const name = merchant ? merchant.name : null
  const category = merchant ? merchant.category : null
  const choice: MerchantChoice | null = merchant ? { merchantId: merchant.id } : null
  return {
    config, error, merchant, name, category, choice,
    select: useCallback((m: Merchant) => store({ id: m.id }), []),
    clear: useCallback(() => store(null), []),
  }
}
