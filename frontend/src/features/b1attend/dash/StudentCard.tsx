import { findUniversity } from '../../account/universities'
import ReflectiveCard from '../../../shared/ReflectiveCard'
import { useB1attendTheme } from '../data/theme'
import { useB1attendLanguage as useLanguage } from '../i18n'
import { useAttendContext } from './data'
import { GlassCard } from './ui'

/** Digital student card on the same reflective card the B1Pay wallet uses. Display only: the number is masked and it is not an official document. */
export function StudentCard() {
  const { t } = useLanguage()
  const { session } = useAttendContext()
  const theme = useB1attendTheme()
  const university = findUniversity(session.university ?? 'num')
  const id = session.studentId ?? ''
  const masked = id.length > 4 ? `${id.slice(0, id.length - 4)}****` : '****'
  return (
    <GlassCard className="pw-card ba-idc" aria-labelledby="idcard-title">
      <div className="pw-card-head"><h2 id="idcard-title">{t('Student identity')}</h2></div>
      <ReflectiveCard className="pw-rcard" theme="dark" tint={theme === 'light' ? '#10b981' : '#34d399'} width="100%" height={210} radius={22}
        intro={false} blurStrength={8} badge="B1Attend" status={t('Student')} statusColor="#34d399" name={session.name}
        role={university?.name ?? ''} idLabel={t('Student number')} idValue={masked} />
      <small className="pw-fine">{t('BioOne student identity. A demo concept, not an official document.')}</small>
    </GlassCard>
  )
}
