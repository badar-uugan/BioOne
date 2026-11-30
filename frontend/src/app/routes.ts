import { redirect } from 'react-router-dom'
import type { RouteObject } from 'react-router-dom'
import { route as home } from '../features/bioone/route'
import { productRoutes } from './products'
import { Shell } from './Shell'
import { MissingPage } from './MissingPage'

export const routes: RouteObject[] = [{
  Component: Shell,
  children: [{ path: '/index.html', loader: () => redirect('/') }, home, { path: '/register', lazy: async () => ({ Component: (await import('../features/account/Register')).Register }) }, ...productRoutes, { path: '*', Component: MissingPage }],
}]
