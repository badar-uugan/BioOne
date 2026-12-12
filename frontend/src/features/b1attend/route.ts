import { redirect, type RouteObject } from 'react-router-dom'
import { Layout } from './Layout'
import { Overview } from './Overview'
import { product } from './product'

export const route = {
  path: product.path,
  children: [
    { Component: Layout, children: [{ index: true, Component: Overview }] },
    // One BioOne sign-in for every product: the old product login URLs forward to it.
    { path: 'login', loader: () => redirect('/login?from=b1attend') },
    { path: 'course/:courseId', loader: ({ params }) => redirect(`/b1attend/dashboard/classes/${params.courseId}`) },
    // The instructor side of the demo (fictional teachers and classes). Kept inside the site shell, like the B1Pay demo POS.
    { path: 'demo-teacher', lazy: async () => ({ Component: (await import('./TeacherDemo')).TeacherDemo }) },
    // Old role-picker URLs.
    { path: 'teacher', loader: () => redirect('/b1attend/demo-teacher') },
    { path: 'student', loader: () => redirect('/b1attend/dashboard') },
  ],
} satisfies RouteObject

/** The signed-in student's own dashboard sits outside the site shell (no marketing navigation), like the B1Pay wallet. */
export const studentRoute = {
  path: `${product.path}/dashboard`,
  lazy: async () => ({ Component: (await import('./dash/AttendShell')).AttendShell }),
  children: [
    { index: true, lazy: async () => ({ Component: (await import('./dash/Home')).Home }) },
    { path: 'classes', lazy: async () => ({ Component: (await import('./dash/Classes')).Classes }) },
    { path: 'classes/:courseId', lazy: async () => ({ Component: (await import('./StudentCourse')).StudentCourse }) },
    { path: 'schedule', lazy: async () => ({ Component: (await import('./dash/Schedule')).Schedule }) },
    { path: 'attendance', lazy: async () => ({ Component: (await import('./dash/Attendance')).Attendance }) },
    { path: 'settings', lazy: async () => ({ Component: (await import('./dash/Settings')).Settings }) },
  ],
} satisfies RouteObject

export { product }
