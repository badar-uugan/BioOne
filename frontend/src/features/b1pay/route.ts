import type { RouteObject } from 'react-router-dom'
import { Layout } from './Layout'
import { Overview } from './Overview'
import { product } from './product'

export const route = {
  path: product.path,
  children: [
    { Component: Layout, children: [{ index: true, Component: Overview }] },
    { path: 'login', lazy: async () => ({ Component: (await import('./Login')).Login }) },
    { path: 'dashboard', lazy: async () => ({ Component: (await import('./Dashboard')).Dashboard }) },
  ],
} satisfies RouteObject

/** Merchant terminal lives outside /b1pay on purpose: it is the shop's screen, not the customer's site. */
export const posRoute = {
  path: '/demo-pos',
  lazy: async () => ({ Component: (await import('./PosPage')).PosPage }),
} satisfies RouteObject

export { product }
