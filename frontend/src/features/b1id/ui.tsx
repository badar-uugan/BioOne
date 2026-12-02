import { Hand, MousePointerClick, PenLine, ScanFace } from 'lucide-react'
import { useB1idLanguage as useLanguage } from './i18n'
import type { Course, DisplayStatus, Method } from './data/mock'
import { initials, statusLabels } from './format'

const methodIcons = { palm: Hand, face: ScanFace, demo: MousePointerClick, manual: PenLine }
const methodLabels: Record<Method, string> = { palm: 'Palm', face: 'Face', demo: 'Demo check-in', manual: 'Manual' }

export function StatusPill({ status }: { status: DisplayStatus }) {
  const { t } = useLanguage()
  return <span className={`b1id-pill is-${status}`}>{t(statusLabels[status])}</span>
}

export function MethodTag({ method }: { method: Method }) {
  const { t } = useLanguage()
  const Icon = methodIcons[method]
  return (
    <span className="b1id-method">
      <Icon size={14} aria-hidden="true" />
      {t(methodLabels[method])}
    </span>
  )
}

export function Avatar({ name }: { name: string }) {
  return <span className="b1id-avatar" aria-hidden="true">{initials(name)}</span>
}

export function Schedule({ course }: { course: Course }) {
  const { t } = useLanguage()
  return <>{course.days.map(day => t(day)).join(' · ')} {course.time} · {t(course.room)}</>
}
