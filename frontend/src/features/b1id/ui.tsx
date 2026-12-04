import { BadgeCheck, Hand, PenLine, ScanFace } from 'lucide-react'
import { useB1idLanguage as useLanguage } from './i18n'
import type { DisplayStatus, Method, Modality } from './data/types'
import { initials, statusLabels } from './format'

const methodIcons = { palm: Hand, face: ScanFace, manual: PenLine }
const methodLabels: Record<Method, string> = { palm: 'Palm', face: 'Face', manual: 'Manual' }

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

/** Small palm / face icons: which biometric templates a student has. `real` marks a BioOne backend account. */
export function EnrolledBadges({ enrolled, real }: { enrolled: Modality[]; real?: boolean }) {
  const { t } = useLanguage()
  return (
    <span className="b1id-enrolled">
      {enrolled.includes('palm') && <span title={t('Palm enrolled')}><Hand size={13} aria-label={t('Palm enrolled')} /></span>}
      {enrolled.includes('face') && <span title={t('Face enrolled')}><ScanFace size={13} aria-label={t('Face enrolled')} /></span>}
      {!enrolled.length && <span className="is-none">{t('No biometric')}</span>}
      {real && <span className="is-real" title={t('Real BioOne account')}><BadgeCheck size={13} aria-label={t('Real BioOne account')} /></span>}
    </span>
  )
}

export function Avatar({ name }: { name: string }) {
  return <span className="b1id-avatar" aria-hidden="true">{initials(name)}</span>
}

export function Schedule({ course }: { course: { schedule?: string; room?: string } }) {
  return <>{[course.schedule, course.room].filter(Boolean).join(' · ')}</>
}
