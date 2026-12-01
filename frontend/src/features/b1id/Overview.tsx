import { useState } from 'react'
import { BookOpen, Check, ClipboardList } from 'lucide-react'
import { useLanguage } from '../../app/language'

const roster = ['S-101', 'S-102', 'S-103']

export function Overview() {
  const { t } = useLanguage()
  const [session, setSession] = useState<'ready' | 'open' | 'closed'>('ready')
  const [present, setPresent] = useState<string[]>([])
  const open = session === 'open'
  return (
    <section className="service-panel attendance-panel" aria-labelledby="class-title">
      <div className="panel-bar"><span><BookOpen size={18} /> B1ID</span><span>{t('Demo classroom')}</span></div>
      <div className="panel-body">
        <div className="class-header">
          <div><p className="course-code">CS–101</p><h2 id="class-title">{t('Intro to computing')}</h2></div>
          <ClipboardList size={27} />
        </div>
        <div className="session-status" aria-live="polite">
          <span>{t(open ? 'Check-in open' : session === 'closed' ? 'Session closed' : 'Ready for class')}</span>
          <strong>{present.length} / {roster.length} {t('checked in')}</strong>
        </div>
        <ul className="class-roster">
          {roster.map(id => <li key={id}>
            <span>{id}</span>
            {present.includes(id) ? <span className="attended"><Check size={16} />{t('Checked in')}</span>
              : open ? <button type="button" aria-label={t('Mark present') + ' · ' + id} onClick={() => setPresent(previous => previous.includes(id) ? previous : [...previous, id])}>{t('Mark present')}</button>
              : <span className="roster-note">{t(session === 'closed' ? 'Unmarked' : 'Waiting')}</span>}
          </li>)}
        </ul>
        <button type="button" className="panel-action" onClick={() => {
          if (open) setSession('closed')
          else {
            setPresent([])
            setSession('open')
          }
        }}>{t(open ? 'Close check-in' : session === 'closed' ? 'Start new session' : 'Open check-in')}</button>
      </div>
      <p className="panel-foot">{t('Practice manual attendance with three fictional students.')}</p>
    </section>
  )
}
