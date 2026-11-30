import type { RouteObject } from 'react-router-dom'
import { Layout } from './Layout'
import { Overview } from './Overview'
import { product } from './product'

export const route = {
  path: product.path,
  Component: Layout,
  children: [{ index: true, Component: Overview }],
} satisfies RouteObject

export { product }
