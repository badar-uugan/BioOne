import { Link } from 'react-router-dom'
import { findTeacher } from '../data/mock'
import { useB1attendLanguage as useLanguage } from '../i18n'
import { Schedule } from '../ui'
import { StudentRequests } from '../StudentRequests'
import { findUniversity } from '../../account/universities'
import { useAttendContext } from './data'
import { Bar, GlassCard } from './ui'

const BASE = '/b1attend/dashboard'

export function Classes() {
  const { t } = useLanguage()
  const { session, data } = useAttendContext()
  const university = findUniversity(session.university ?? 'num')
  return (
    <div className="pw-stack">
      <div className="pw-head"><h1>{t('My classes')}</h1><p>{university?.short} · {session.studentId}</p></div>
      {data.offline && <p className="pw-error" role="alert">{t('Cannot reach the BioOne backend.')}</p>}
      {!data.classes.length && <p className="pw-empty">{t('You are not on any class roster yet.')}</p>}
      <ul className="ba-grid is-wide">
        {data.classes.map(({ course, rate, open, today }) => {
          const record = open?.records[data.studentId]
          return (
            <li key={course.id}>
              <Link to={`${BASE}/classes/${course.id}`}>
                <GlassCard className="pw-card ba-course" interactive>
                  <span className="ba-code">{course.code}{today && <em>{t('Today')}</em>}</span>
                  <strong>{t(course.title)}</strong>
                  <small className="ba-muted"><Schedule course={course} /> · {findTeacher(course.teacherId)?.name}</small>
                  <span className="ba-course-rate"><b>{rate ? `${rate.rate}%` : '–'}</b><small>{rate ? `${rate.attended}/${rate.total}` : t('No class held yet')}</small></span>
                  <Bar value={rate?.rate ?? null} />
                  {open && !record && <span className="ba-live"><i aria-hidden="true" />{t('Open now: scan at the classroom terminal')}</span>}
                </GlassCard>
              </Link>
            </li>
          )
        })}
      </ul>
      {session.mode === 'api' && <StudentRequests studentId={data.studentId} university={session.university} />}
    </div>
  )
}
