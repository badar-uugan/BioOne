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
        { path: 'teacher', lazy: async () => ({ Component: (await import('./Teacher')).Teacher }) },
        { path: 'student', lazy: async () => ({ Component: (await import('./Student')).Student }) },
      ],
    },
  ],
} satisfies RouteObject

export { product }
