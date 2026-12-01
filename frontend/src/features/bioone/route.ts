import type { RouteObject } from 'react-router-dom'
import { replace } from 'react-router-dom'
import { Layout } from './Layout'
import { Home } from './Home'

export const route = {
  path: '/',
  Component: Layout,
  children: [
    { index: true, Component: Home },
    { path: 'about', loader: () => replace('/') },
  ],
} satisfies RouteObject
