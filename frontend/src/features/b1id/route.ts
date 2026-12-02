import { redirect, type RouteObject } from 'react-router-dom'
import { Layout } from './Layout'
import { Overview } from './Overview'
import { product } from './product'

export const route = {
  path: product.path,
  children: [
    { Component: Layout, children: [{ index: true, Component: Overview }] },
    { path: 'login', lazy: async () => ({ Component: (await import('./Login')).Login }) },
    { path: 'dashboard', lazy: async () => ({ Component: (await import('./Dashboard')).Dashboard }) },
    // Old role-picker URLs: the signed-in account now decides the view.
    { path: 'teacher', loader: () => redirect('/b1id/dashboard') },
    { path: 'student', loader: () => redirect('/b1id/dashboard') },
  ],
} satisfies RouteObject

/** Classroom door terminal lives outside /b1id on purpose: it is the room's device, not a student's page. */
export const checkinRoute = {
  path: '/demo-checkin',
  lazy: async () => ({ Component: (await import('./checkin/CheckinPage')).CheckinPage }),
} satisfies RouteObject

export { product }
