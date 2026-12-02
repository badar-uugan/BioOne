import type { RouteObject } from 'react-router-dom'
import { Layout } from './Layout'
import { Overview } from './Overview'
import { product } from './product'

export const route = {
  path: product.path,
  children: [
    { Component: Layout, children: [{ index: true, Component: Overview }] },
    {
      lazy: async () => ({ Component: (await import('./Workspace')).Workspace }),
      children: [
        { path: 'pos', lazy: async () => ({ Component: (await import('./pos/PosTerminal')).PosTerminal }) },
        { path: 'wallet', lazy: async () => ({ Component: (await import('./Wallet')).Wallet }) },
      ],
    },
  ],
} satisfies RouteObject

export { product }
