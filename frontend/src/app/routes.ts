import { redirect } from 'react-router-dom'
import type { RouteObject } from 'react-router-dom'
import { route as home } from '../features/bioone/route'
import { productRoutes } from './products'
import { posRoute } from '../features/b1pay/route'
import { checkinRoute } from '../features/b1id/route'
import { Shell } from './Shell'
import { MissingPage } from './MissingPage'

export const routes: RouteObject[] = [{
  Component: Shell,
  children: [{ path: '/index.html', loader: () => redirect('/') }, home, { path: '/register', lazy: async () => ({ Component: (await import('../features/account/Register')).Register }) }, ...productRoutes, posRoute, checkinRoute, { path: '*', Component: MissingPage }],
}]
