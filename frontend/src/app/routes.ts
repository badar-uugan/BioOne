import { redirect } from 'react-router-dom'
import type { RouteObject } from 'react-router-dom'
import { route as home } from '../features/bioone/route'
import { productRoutes } from './products'
import { legacyPosRoute, walletRoute } from '../features/b1pay/route'
import { studentRoute } from '../features/b1attend/route'
import { adminRoute } from '../features/admin/route'
import { dashboardRoute as passDashboardRoute, gateRoute as passGateRoute, route as passRoute } from '../features/b1pass/route'
import { dashboardRoute as careDashboardRoute, clinicRoute as careClinicRoute, route as careRoute } from '../features/b1care/route'
import { Shell } from './Shell'
import { MissingPage } from './MissingPage'

export const routes: RouteObject[] = [adminRoute, walletRoute, studentRoute, passDashboardRoute, passGateRoute, careDashboardRoute, careClinicRoute, {
  Component: Shell,
  children: [{ path: '/index.html', loader: () => redirect('/') }, home, { path: '/login', lazy: async () => ({ Component: (await import('../features/account/Login')).Login }) }, { path: '/forgot-password', lazy: async () => ({ Component: (await import('../features/account/ForgotPassword')).ForgotPassword }) }, { path: '/profile', lazy: async () => ({ Component: (await import('../features/account/AccountLayout')).AccountLayout }), children: [{ index: true, lazy: async () => ({ Component: (await import('../features/account/Profile')).Profile }) }, { path: 'biometrics', lazy: async () => ({ Component: (await import('../features/account/ProfileBiometrics')).ProfileBiometrics }) }] }, { path: '/register', lazy: async () => ({ Component: (await import('../features/account/Register')).Register }) }, ...productRoutes, passRoute, careRoute, legacyPosRoute, { path: '/demo-checkin', loader: () => redirect('/b1attend') }, { path: '*', Component: MissingPage }],
}]
