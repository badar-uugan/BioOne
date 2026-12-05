import type { RouteObject } from 'react-router-dom'

/** Standalone, like /demo-pos: the console is not part of the public site shell. The server enforces access on every call. */
export const adminRoute = {
  path: '/admin',
  lazy: async () => ({ Component: (await import('./AdminPage')).AdminPage }),
} satisfies RouteObject
