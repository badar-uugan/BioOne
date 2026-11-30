import type { RouteObject } from 'react-router-dom'
import { Layout } from './Layout'
import { Home } from './Home'

export const route = {
  path: '/',
  Component: Layout,
  children: [
    { index: true, Component: Home },
    { path: 'technology', lazy: async () => ({ Component: (await import('./pages/TechnologyPage')).TechnologyPage }) },
    { path: 'technology/palm', lazy: async () => ({ Component: (await import('./pages/PalmPage')).PalmPage }) },
    { path: 'technology/face', lazy: async () => ({ Component: (await import('./pages/FacePage')).FacePage }) },
    { path: 'developers', lazy: async () => ({ Component: (await import('./pages/DevelopersPage')).DevelopersPage }) },
    { path: 'about', lazy: async () => ({ Component: (await import('./pages/AboutPage')).AboutPage }) },
    { path: 'demo', lazy: async () => ({ Component: (await import('./pages/DemoPage')).DemoPage }) },
  ],
} satisfies RouteObject
