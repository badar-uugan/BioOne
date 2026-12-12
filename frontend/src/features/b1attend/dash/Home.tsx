import type { ElementType } from 'react'
import { BadgeCheck, CalendarDays, ChartColumn, Fingerprint, IdCard, ScanLine } from 'lucide-react'
import { Link } from 'react-router-dom'
import { findUniversity } from '../../account/universities'
import { useWideScreen } from '../../b1pay/wallet/theme'
import { useFormat } from '../format'
import { useB1attendLanguage as useLanguage } from '../i18n'
import { Schedule } from '../ui'
import { useAttendContext, weekBars } from './data'
import { Bar, GlassCard, Ring, Status, WeekBars } from './ui'
import { StudentCard } from './StudentCard'

const BASE = '/b1attend/dashboard'

export function Home() {
  const { t } = useLanguage()
  const format = useFormat()
  const { session, data } = useAttendContext()
  const wide = useWideScreen()
  const Hero: ElementType = wide ? GlassCard : 'section'
  const university = findUniversity(session.university ?? 'num')
  const enrolled = session.enrolled.length > 0 && session.b1attendActive
  const today = data.classes.filter(row => row.today)
  const bars = weekBars(data.log)
  const quick = [
    { to: `${BASE}/settings`, label: 'Student identity', icon: IdCard },
    { to: `${BASE}/schedule`, label: 'Schedule', icon: CalendarDays },
    { to: `${BASE}/attendance`, label: 'Attendance', icon: ChartColumn },
    { to: `${BASE}/settings`, label: 'Biometrics', icon: Fingerprint },
  ]
  return (
    <div className="pw-home ba-home">
      <Hero className="pw-hero" aria-label={t('Attendance')}>
        <div className="pw-hello">
          <div><p>{t('Good day')}</p><h1>{session.name}</h1>
            <small className="ba-sub">{university?.short}{session.studentId ? ` · ${session.studentId}` : ''}</small></div>
          <span className={`ba-badge${enrolled ? ' is-on' : ''}`}>{enrolled ? <BadgeCheck size={15} aria-hidden="true" /> : <Fingerprint size={15} aria-hidden="true" />}{t(enrolled ? 'Biometric enrolled' : 'Not enrolled')}</span>
        </div>
        <div className="ba-rate">
          <Ring value={data.rate} />
          <div>
            <span>{t('Overall attendance')}</span>
            <strong>{data.held ? `${data.attended} / ${data.held}` : '–'}</strong>
            <small>{data.held ? t('classes attended') : t('No class has been held yet.')}</small>
          </div>
        </div>
        <nav className="pw-quick" aria-label={t('Quick actions')}>
          {quick.map(({ to, label, icon: Icon }, index) => (
            <Link key={to} to={to} className={index === 0 ? 'is-primary' : undefined}>
              <GlassCard className="pw-qi" interactive tint={index === 0 ? '#10b981' : undefined}><Icon size={24} strokeWidth={1.6} aria-hidden="true" /></GlassCard>{t(label)}
            </Link>
          ))}
        </nav>
      </Hero>

      <div className="pw-sheet">
        <div className="ba-main">
        <div className="ba-stats">
          <GlassCard className="pw-card ba-stat"><span>{t('Present')}</span><strong>{data.counts.present + data.counts.late}</strong><small>{t('This term')}</small></GlassCard>
          <GlassCard className="pw-card ba-stat"><span>{t('Classes')}</span><strong>{data.courses.length}</strong><small>{t('This term')}</small></GlassCard>
          <GlassCard className="pw-card ba-stat is-bad"><span>{t('Absent')}</span><strong>{data.counts.absent}</strong><small>{t('This term')}</small></GlassCard>
        </div>

        <GlassCard className="pw-card ba-today" aria-labelledby="today-title">
          <div className="pw-card-head"><h2 id="today-title">{t('Today’s classes')}</h2><Link to={`${BASE}/schedule`}>{t('View all')}</Link></div>
          {!today.length && <p className="pw-empty">{t('No classes today.')}</p>}
          <ul className="ba-list">
            {today.map(({ course, open }) => {
              const record = open?.records[data.studentId]
              return (
                <li key={course.id}>
                  <Link to={`${BASE}/classes/${course.id}`} className="ba-row">
                    <span className="ba-row-main"><strong>{t(course.title)}</strong><small>{course.time} · <Schedule course={course} /></small></span>
                    {record ? <Status status={record.status} />
                      : open ? <span className="ba-live"><ScanLine size={14} aria-hidden="true" />{t('Open now')}</span>
                      : <span className="ba-muted">{t('Not open')}</span>}
                  </Link>
                </li>
              )
            })}
          </ul>
        </GlassCard>

        <GlassCard className="pw-card ba-week" aria-labelledby="week-title">
          <div className="pw-card-head"><h2 id="week-title">{t('Attendance this week')}</h2><span className="pw-fine">{t('7 days')}</span></div>
          <WeekBars bars={bars} />
          <p className="pw-fine">{t('Only days with a held class show a bar.')}</p>
        </GlassCard>

        <section className="ba-courses" aria-labelledby="courses-title">
          <div className="pw-card-head"><h2 id="courses-title">{t('My classes')}</h2><Link to={`${BASE}/classes`}>{t('View all')}</Link></div>
          {!data.classes.length && <p className="pw-empty">{t('You are not on any class roster yet.')}</p>}
          <ul className="ba-grid">
            {data.classes.slice(0, 4).map(({ course, rate }) => (
              <li key={course.id}>
                <Link to={`${BASE}/classes/${course.id}`}>
                  <GlassCard className="pw-card ba-course" interactive>
                    <span className="ba-code">{course.code}</span>
                    <strong>{t(course.title)}</strong>
                    <span className="ba-course-rate"><b>{rate ? `${rate.rate}%` : '–'}</b><small>{rate ? `${rate.attended}/${rate.total}` : t('No class held yet')}</small></span>
                    <Bar value={rate?.rate ?? null} />
                  </GlassCard>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <GlassCard className="pw-card ba-recent" aria-labelledby="recent-title">
          <div className="pw-card-head"><h2 id="recent-title">{t('Recent attendance')}</h2><Link to={`${BASE}/attendance`}>{t('View history')}</Link></div>
          {!data.log.length && <p className="pw-empty">{t('Nothing recorded yet.')}</p>}
          <ul className="ba-list">
            {data.log.slice(0, 4).map(row => (
              <li key={row.session.id} className="ba-row">
                <span className="ba-row-main"><strong>{t(row.course.title)}</strong><small>{format.date(row.at)} · {format.time(row.at)}</small></span>
                <Status status={row.status} />
              </li>
            ))}
          </ul>
        </GlassCard>
        </div>
        <div className="ba-idcard"><StudentCard /></div>
      </div>
    </div>
  )
}
