import type { RouteObject } from 'react-router-dom'
import { redirect } from 'react-router-dom'
import { Layout } from './Layout'
import { Overview } from './Overview'
import { product } from './product'

export const route = {
  path: product.path,
  children: [
    { Component: Layout, children: [{ index: true, Component: Overview }] },
    // One BioOne sign-in for every product: the old product login URLs forward to it.
    { path: 'login', loader: () => redirect('/login?from=b1pay') },
    // The merchant terminal (demo). Kept inside the site shell; it is the shop's screen, not the customer's app.
    { path: 'demo-pos', lazy: async () => ({ Component: (await import('./PosPage')).PosPage }) },
  ],
} satisfies RouteObject

/** The signed-in wallet is its own app (sidebar, bottom navigation), so it sits outside the site shell like /admin. */
export const walletRoute = {
  lazy: async () => ({ Component: (await import('./wallet/WalletShell')).WalletShell }),
  children: [
    { path: '/b1pay/dashboard', lazy: async () => ({ Component: (await import('./wallet/Home')).Home }) },
    { path: '/b1pay/transactions', lazy: async () => ({ Component: (await import('./wallet/Transactions')).Transactions }) },
    { path: '/b1pay/transactions/:id', lazy: async () => ({ Component: (await import('./wallet/TransactionDetail')).TransactionDetail }) },
    { path: '/b1pay/finance', lazy: async () => ({ Component: (await import('./wallet/Finance')).Finance }) },
    { path: '/b1pay/biometrics', lazy: async () => ({ Component: (await import('./wallet/Biometrics')).Biometrics }) },
    { path: '/b1pay/top-up', lazy: async () => ({ Component: (await import('./wallet/TopUp')).TopUp }) },
    { path: '/b1pay/settings', lazy: async () => ({ Component: (await import('./wallet/Settings')).Settings }) },
  ],
} satisfies RouteObject

/** The terminal used to live at /demo-pos. */
export const legacyPosRoute = { path: '/demo-pos', loader: () => redirect('/b1pay/demo-pos') } satisfies RouteObject

export { product }
