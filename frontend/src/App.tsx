import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { LanguageProvider } from './app/LanguageProvider'
import { routes } from './app/routes'

const router = createBrowserRouter(routes)

export default function App() {
  return (
    <LanguageProvider>
      <RouterProvider router={router} />
    </LanguageProvider>
  )
}
