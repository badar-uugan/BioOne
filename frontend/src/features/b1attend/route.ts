import { redirect, type RouteObject } from 'react-router-dom'
import { Layout } from './Layout'
import { Overview } from './Overview'
import { product } from './product'

export const route = {
  path: product.path,
  children: [
    { Component: Layout, children: [{ index: true, Component: Overview }] },
    { path: 'login', lazy: async () => ({ Component: (await import('./Login')).Login }) },
    { path: 'course/:courseId', lazy: async () => ({ Component: (await import('./StudentCourse')).StudentCourse }) },
    { path: 'dashboard', lazy: async () => ({ Component: (await import('./Dashboard')).Dashboard }) },
    // Old role-picker URLs: the signed-in account now decides the view.
    { path: 'teacher', loader: () => redirect('/b1attend/dashboard') },
    { path: 'student', loader: () => redirect('/b1attend/dashboard') },
  ],
} satisfies RouteObject

export { product }
