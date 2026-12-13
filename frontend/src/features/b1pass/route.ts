import { redirect, type RouteObject } from 'react-router-dom'
import { product } from './product'

/** Public B1Pass pages inside the site shell: the landing page and the organizer demo (like the B1Attend teacher demo). */
export const route = {
  path: product.path,
  children: [
    { index: true, lazy: async () => ({ Component: (await import('./Landing')).Landing }) },
    { path: 'login', loader: () => redirect('/login?next=/b1pass/dashboard') },
    { path: 'demo-organizer', lazy: async () => ({ Component: (await import('./organizer/OrganizerDemo')).OrganizerDemo }) },
    { path: 'demo-organizer/:id', lazy: async () => ({ Component: (await import('./organizer/OrganizerDemo')).OrganizerDemo }) },
  ],
} satisfies RouteObject

/** The signed-in B1Pass app sits outside the site shell, like the B1Pay wallet and the B1Attend dashboard. */
export const dashboardRoute = {
  lazy: async () => ({ Component: (await import('./dash/PassShell')).PassShell }),
  children: [
    { path: '/b1pass/dashboard', lazy: async () => ({ Component: (await import('./dash/Home')).Home }) },
    { path: '/b1pass/marketplace', lazy: async () => ({ Component: (await import('./dash/Marketplace')).Marketplace }) },
    { path: '/b1pass/events/:id', lazy: async () => ({ Component: (await import('./dash/EventDetail')).EventDetail }) },
    { path: '/b1pass/passes', lazy: async () => ({ Component: (await import('./dash/Passes')).Passes }) },
    { path: '/b1pass/passes/:id', lazy: async () => ({ Component: (await import('./dash/PassDetail')).PassDetail }) },
    { path: '/b1pass/history', lazy: async () => ({ Component: (await import('./dash/History')).History }) },
  ],
} satisfies RouteObject

/** The gate is a full-screen kiosk, so it has no site navigation either. */
export const gateRoute = {
  path: '/b1pass/demo-gate',
  lazy: async () => ({ Component: (await import('./gate/DemoGate')).DemoGate }),
} satisfies RouteObject

export { product }
