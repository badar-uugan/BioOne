import type { ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'

/** "← Name" link that returns to the page the visitor came from; with no earlier page in this tab it goes to `fallback`. */
export function BackLink({ fallback, children }: { fallback: string; children: ReactNode }) {
  const navigate = useNavigate()
  const location = useLocation()
  const cameFromApp = location.key !== 'default'
  return (
    <a className="service-back" href={fallback} onClick={event => {
      event.preventDefault()
      if (cameFromApp) navigate(-1)
      else navigate(fallback)
    }}>
      <ArrowLeft size={16} aria-hidden="true" />{children}
    </a>
  )
}
