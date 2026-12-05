import { redirect } from 'react-router-dom'
import type { RouteObject } from 'react-router-dom'
import { route as home } from '../features/bioone/route'
import { productRoutes } from './products'
import { legacyPosRoute, walletRoute } from '../features/b1pay/route'
import { adminRoute } from '../features/admin/route'
import { Shell } from './Shell'
import { MissingPage } from './MissingPage'

export const routes: RouteObject[] = [adminRoute, walletRoute, {
  Component: Shell,
  children: [{ path: '/index.html', loader: () => redirect('/') }, home, { path: '/register', lazy: async () => ({ Component: (await import('../features/account/Register')).Register }) }, ...productRoutes, legacyPosRoute, { path: '/demo-checkin', loader: () => redirect('/b1attend') }, { path: '*', Component: MissingPage }],
}]
