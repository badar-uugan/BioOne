import { useFormat } from '../format'
import { useB1attendLanguage as useLanguage } from '../i18n'
import { StudentExcuse } from '../StudentExcuse'
import { useAttendContext, weekBars } from './data'
import { GlassCard, Ring, Status, WeekBars } from './ui'
import { MethodTag } from '../ui'


export function Attendance() {
  const { t } = useLanguage()
  const format = useFormat()
  const { data } = useAttendContext()
  const bars = weekBars(data.log)
  const tiles = [
    { key: 'present', label: 'Present', value: data.counts.present },
    { key: 'late', label: 'Late', value: data.counts.late },
    { key: 'absent', label: 'Absent', value: data.counts.absent },
    { key: 'excused', label: 'Excused', value: data.counts.excused },
  ]
  return (
    <div className="pw-stack">
      <div className="pw-head"><h1>{t('Attendance')}</h1><p>{t('Every class you were marked in, newest first.')}</p></div>
      <div className="ba-att-top">
        <GlassCard className="pw-card ba-ring-card" aria-label={t('Overall attendance')}>
          <Ring value={data.rate} size={150} />
          <div><span className="pw-label">{t('Overall attendance')}</span><strong className="ba-big">{data.held ? `${data.attended} / ${data.held}` : '–'}</strong><small className="ba-muted">{t('classes attended')}</small></div>
        </GlassCard>
        <ul className="ba-tiles">
          {tiles.map(tile => (
            <li key={tile.key}><GlassCard className={`pw-card ba-tile is-${tile.key}`}><span>{t(tile.label)}</span><strong>{tile.value}</strong></GlassCard></li>
          ))}
        </ul>
      </div>
      <GlassCard className="pw-card ba-week" aria-labelledby="week2-title">
        <div className="pw-card-head"><h2 id="week2-title">{t('Attendance this week')}</h2></div>
        <WeekBars bars={bars} />
      </GlassCard>
      <GlassCard className="pw-card" aria-labelledby="log-title">
        <div className="pw-card-head"><h2 id="log-title">{t('History')}</h2><span className="pw-fine">{data.log.length}</span></div>
        {!data.log.length && <p className="pw-empty">{t('Nothing recorded yet.')}</p>}
        <ul className="ba-list">
          {data.log.map(row => (
            <li key={row.session.id} className="ba-row">
              <span className="ba-row-main"><strong>{t(row.course.title)}</strong>
                <small>{format.date(row.at)} · {format.time(row.at)}{row.record ? <> · <MethodTag method={row.record.method} /></> : null}</small></span>
              <Status status={row.status} />
            </li>
          ))}
        </ul>
      </GlassCard>
      {data.courses.length > 0 && <StudentExcuse studentId={data.studentId} courses={data.courses} />}
    </div>
  )
}
