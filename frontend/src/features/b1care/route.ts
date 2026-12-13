import { redirect, type RouteObject } from 'react-router-dom'
import { product } from './product'

/** Public B1Care pages inside the site shell: the landing page and the doctor demo (like the B1Attend teacher demo). */
export const route = {
  path: product.path,
  children: [
    { index: true, lazy: async () => ({ Component: (await import('./Landing')).Landing }) },
    { path: 'login', loader: () => redirect('/login?next=/b1care/dashboard') },
    { path: 'demo-doctor', lazy: async () => ({ Component: (await import('./doctor/DoctorDemo')).DoctorDemo }) },
    { path: 'demo-doctor/:id', lazy: async () => ({ Component: (await import('./doctor/DoctorDemo')).DoctorDemo }) },
    { path: 'demo-doctor/:id/:appointmentId', lazy: async () => ({ Component: (await import('./doctor/Consultation')).Consultation }) },
  ],
} satisfies RouteObject

/** The signed-in patient portal sits outside the site shell, like the B1Pay wallet and the B1Pass dashboard. */
export const dashboardRoute = {
  lazy: async () => ({ Component: (await import('./dash/CareShell')).CareShell }),
  children: [
    { path: '/b1care/dashboard', lazy: async () => ({ Component: (await import('./dash/Home')).Home }) },
    { path: '/b1care/appointments', lazy: async () => ({ Component: (await import('./dash/Appointments')).Appointments }) },
    { path: '/b1care/book', lazy: async () => ({ Component: (await import('./dash/Book')).Book }) },
    { path: '/b1care/records', lazy: async () => ({ Component: (await import('./dash/Records')).Records }) },
    { path: '/b1care/records/:id', lazy: async () => ({ Component: (await import('./dash/Records')).RecordDetail }) },
    { path: '/b1care/prescriptions', lazy: async () => ({ Component: (await import('./dash/Prescriptions')).Prescriptions }) },
  ],
} satisfies RouteObject

/** The check-in kiosk is full screen, so it has no site navigation either. */
export const clinicRoute = {
  path: '/b1care/demo-clinic',
  lazy: async () => ({ Component: (await import('./clinic/DemoClinic')).DemoClinic }),
} satisfies RouteObject

export { product }
