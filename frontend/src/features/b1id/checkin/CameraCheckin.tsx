import { useCallback, useEffect, useState } from 'react'
import { Check, Hand, ScanFace, X } from 'lucide-react'
import { PalmCapture } from '../../account/PalmCapture'
import { FaceCapture } from '../../account/FaceCapture'
import { b1id } from '../data/api'
import { summarize, type ClassSession, type CourseDetail, type Modality } from '../data/types'
import { useFormat } from '../format'
import { useB1idLanguage as useLanguage } from '../i18n'
import { Avatar, MethodTag, StatusPill } from '../ui'
import { identifyPalm } from './realPalm'
import { feedback, type VoiceLine } from './voice'

type Phase =
  | { name: 'scan'; attempt: number; busy: boolean }
  | { name: 'result'; ok: boolean; title: string; person?: string }

const RESULT_MS = 3200
let attemptSeq = 1
const nextAttempt = () => ++attemptSeq

/** Teacher's camera: students show a palm or face one by one; the roster beside it ticks green as each is recognised. */
export function CameraCheckin({ course, session, onChanged, onClose }: { course: CourseDetail; session: ClassSession; onChanged: () => void; onClose: () => void }) {
  const { t, language } = useLanguage()
  const format = useFormat()
  const [phase, setPhase] = useState<Phase>({ name: 'scan', attempt: 1, busy: false })
  const [modality, setModality] = useState<Modality>('palm')
  const candidates = course.students.filter(s => (modality === 'palm' ? s.palm : s.face)).map(s => s.userId)
  const { attended, total } = summarize(session, course.students.map(s => s.userId))

  useEffect(() => { feedback.prompt('place_palm', language) }, []) // eslint-disable-line react-hooks/exhaustive-deps -- greet once

  useEffect(() => {
    if (phase.name !== 'result') return
    const timer = setTimeout(() => setPhase({ name: 'scan', attempt: nextAttempt(), busy: false }), RESULT_MS)
    return () => clearTimeout(timer)
  }, [phase])

  const fail = useCallback((line: VoiceLine, title: string, person?: string) => {
    feedback.failure(line, language)
    setPhase({ name: 'result', ok: false, title, person })
  }, [language])

  const identify = useCallback(async (samples: string[], attempt: number) => {
    feedback.scan()
    setPhase({ name: 'scan', attempt, busy: true })
    const result = await identifyPalm(samples, candidates, modality)
    if (!result.matched) return fail('not_recognized', 'Not recognised')
    const student = course.students.find(s => s.userId === result.userId)
    const saved = await b1id.checkIn(session.id, result.userId, modality)
    if (!saved.ok) return fail('not_recognized', 'Could not save the check-in')
    onChanged()
    if (saved.data.kind === 'ok') {
      feedback.success(saved.data.status === 'late', language)
      setPhase({ name: 'result', ok: true, title: saved.data.status === 'late' ? 'Checked in · late' : 'Checked in', person: student?.name })
    } else if (saved.data.kind === 'already') {
      feedback.info('already', language)
      setPhase({ name: 'result', ok: true, title: 'Already checked in', person: student?.name })
    } else fail(saved.data.kind === 'closed' ? 'closed' : 'not_enrolled', saved.data.kind === 'closed' ? 'Check-in is closed' : 'Not on this class roster')
  }, [candidates, course.students, fail, language, modality, onChanged, session.id])

  const switchModality = (next: Modality) => {
    setModality(next)
    feedback.prompt(next === 'palm' ? 'place_palm' : 'look_camera', language)
    setPhase({ name: 'scan', attempt: nextAttempt(), busy: false })
  }

  return (
    <div className="b1id-cam">
      <div className="b1id-cam-view">
        <div className="pos-modality" role="radiogroup" aria-label={t('Method')}>
          {(['palm', 'face'] as const).map(m => (
            <button key={m} type="button" role="radio" aria-checked={modality === m} onClick={() => switchModality(m)}>
              {m === 'palm' ? <Hand size={16} /> : <ScanFace size={16} />} {t(m === 'palm' ? 'Palm' : 'Face')}
            </button>
          ))}
        </div>
        {candidates.length === 0 && (
          <p className="b1id-notice" role="status">{t('No student on this class has enrolled this method yet.')}</p>
        )}
        {phase.name === 'scan' && (phase.busy
          ? <p className="b1id-muted" role="status">{t('Matching against {n} students of this class…').replace('{n}', String(candidates.length))}</p>
          : candidates.length > 0 && (
            <div className="pos-palmcap">{modality === 'face'
              ? <FaceCapture key={phase.attempt} needed={2} onDone={samples => void identify(samples, phase.attempt)} onCancel={onClose} />
              : <PalmCapture key={phase.attempt} needed={2} onDone={samples => void identify(samples, phase.attempt)} onCancel={onClose} />}</div>
          ))}
        {phase.name === 'result' && (
          <div className={`b1id-cam-result ${phase.ok ? 'is-ok' : 'is-bad'}`} role={phase.ok ? 'status' : 'alert'}>
            <span className="b1id-cam-icon">{phase.ok ? <Check size={30} strokeWidth={3} aria-hidden="true" /> : <X size={30} aria-hidden="true" />}</span>
            <strong>{t(phase.title)}</strong>
            {phase.person && <span className="b1id-person"><Avatar name={phase.person} /><span><strong>{phase.person}</strong></span></span>}
          </div>
        )}
        <p className="b1id-muted b1id-small">{t('Frames are not stored. Only a palm or face crop is sent, and only this class roster is searched.')}</p>
      </div>

      <section className="b1id-cam-list" aria-labelledby="cam-roster">
        <h3 id="cam-roster">{t('Class roster')} · {attended}/{total}</h3>
        <ul className="b1id-check-list">
          {course.students.map(s => {
            const r = session.records[s.userId]
            const checked = r?.status === 'present' || r?.status === 'late'
            return (
              <li key={s.userId} className={checked ? 'is-checked' : undefined}>
                <span className="b1id-tick" aria-hidden="true"><Check size={14} strokeWidth={3} /></span>
                <span>
                  <strong>{s.name}</strong>
                  <small>{s.studentId ?? ''}{r && <> · {format.time(r.at)} · <MethodTag method={r.method} /></>}</small>
                </span>
                {r ? <StatusPill status={r.status} /> : <span className="b1id-muted">{t('Not yet')}</span>}
              </li>
            )
          })}
          {!course.students.length && <li className="roster-note">{t('No students have joined yet. Share the join code.')}</li>}
        </ul>
      </section>
    </div>
  )
}
