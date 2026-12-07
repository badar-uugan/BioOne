import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Check, Clock, DoorOpen, Hand, RotateCcw, ScanFace, UserX, Users, X } from 'lucide-react'
import { PalmCapture } from '../../account/PalmCapture'
import { FaceCapture } from '../../account/FaceCapture'
import type { Course, Modality } from '../data/mock'
import { findStudent, identifyAndCheckIn, openSessionFor, rosterOf, summarize, useLinked, useSessions } from '../data/store'
import { useFormat } from '../format'
import { useB1attendLanguage as useLanguage } from '../i18n'
import { Avatar, MethodTag, StatusPill } from '../ui'
import { feedback, type VoiceLine } from './voice'

type Outcome = 'ok' | 'late' | 'already' | 'closed' | 'no-match' | 'error'
type Phase =
  | { name: 'scan'; attempt: number; busy: boolean }
  | { name: 'result'; outcome: Outcome; method: Modality; name_?: string; studentId?: string; at?: number; score?: number | null; code?: string }

const RESULT_MS = 4200 // result screen goes back to scanning on its own, like a real door terminal
let attemptSeq = 1
const nextAttempt = () => ++attemptSeq // a new scan attempt restarts the capture

const outcomeLine: Record<Outcome, VoiceLine> = {
  ok: 'checked_in', late: 'late', already: 'already', closed: 'closed', 'no-match': 'not_recognized', error: 'not_recognized',
}
const outcomeTitle: Record<Outcome, string> = {
  ok: 'Checked in', late: 'Checked in · late', already: 'Already checked in',
  closed: 'Check-in is closed', 'no-match': 'Not recognised', error: 'Could not check in',
}
const failureHelp: Partial<Record<Outcome, string>> = {
  'no-match': 'Hold your palm flat and closer, or try your face.',
  closed: 'Ask your teacher to open check-in again.',
}
const errorHelp: Record<string, string> = {
  poor_quality: 'The image was too dark, flat or blurry. Try again with better light.',
  no_face: 'No face was found. Look straight at the camera.',
  multiple_faces: 'Only one person at a time, please.',
  inconsistent_samples: 'Hold still and try again.',
  network: 'Cannot reach the BioOne backend.',
}

/**
 * Check-in camera for one open class session. Palm or face crops go to the server, which searches ONLY this class
 * roster (1:N), decides present or late and stores the record. The browser never says who checked in.
 */
export function Scanner({ course, onLeave }: { course: Course; onLeave: () => void }) {
  const { t, language } = useLanguage()
  const format = useFormat()
  const reduce = useReducedMotion()
  const sessions = useSessions()
  const linked = useLinked()
  const session = openSessionFor(sessions, course.id)
  const sessionId = session?.id
  const roster = rosterOf(course, linked)
  const { counts, attended, total } = summarize(session, roster)
  const registered = roster.filter(id => findStudent(id, linked)?.enrolled.length).length

  const [phase, setPhase] = useState<Phase>({ name: 'scan', attempt: 1, busy: false })
  const [modality, setModality] = useState<Modality>('palm')
  const [gallery, setGallery] = useState(0)
  const live = useRef({ modality, language })
  useEffect(() => { live.current = { modality, language } })

  // Greet once when the camera opens for this class.
  useEffect(() => { feedback.prompt('place_palm', live.current.language) }, [])

  const finish = useCallback((next: Omit<Extract<Phase, { name: 'result' }>, 'name'>) => {
    const lang = live.current.language
    if (next.outcome === 'ok' || next.outcome === 'late') feedback.success(next.outcome === 'late', lang)
    else if (next.outcome === 'already') feedback.info('already', lang)
    else feedback.failure(outcomeLine[next.outcome], lang)
    setPhase({ name: 'result', ...next })
  }, [])

  async function identify(samples: string[], attempt: number) {
    if (!sessionId) return
    feedback.scan()
    setPhase({ name: 'scan', attempt, busy: true })
    const how = live.current.modality
    const result = await identifyAndCheckIn(sessionId, how, samples)
    if (result.kind === 'ok' || result.kind === 'late' || result.kind === 'already') {
      setGallery(result.gallery)
      return finish({ outcome: result.kind, method: how, studentId: result.studentId, name_: result.name, at: result.at, score: result.score })
    }
    if (result.kind === 'no-match') {
      setGallery(result.gallery)
      return finish({ outcome: 'no-match', method: how, score: result.score })
    }
    if (result.kind === 'closed') return finish({ outcome: 'closed', method: how })
    if ('code' in result) finish({ outcome: 'error', method: how, code: result.code })
  }

  // Like a door terminal: the result stays a few seconds, then the next student can scan.
  useEffect(() => {
    if (phase.name !== 'result') return
    const timer = setTimeout(() => setPhase({ name: 'scan', attempt: nextAttempt(), busy: false }), RESULT_MS)
    return () => clearTimeout(timer)
  }, [phase])

  const switchModality = (next: Modality) => {
    setModality(next)
    feedback.prompt(next === 'palm' ? 'place_palm' : 'look_camera', language)
    setPhase({ name: 'scan', attempt: nextAttempt(), busy: false })
  }

  const anim = reduce ? {} : { initial: { opacity: 0, y: 12, scale: 0.98 }, animate: { opacity: 1, y: 0, scale: 1 }, exit: { opacity: 0, y: -12, scale: 0.98 } }
  const good = phase.name === 'result' && (phase.outcome === 'ok' || phase.outcome === 'late' || phase.outcome === 'already')

  return (
    <div className="pos-grid b1attend-term">
      <div className="pos-device">
        <section className={`service-panel pay-panel pos-terminal b1attend-term-panel is-${phase.name}`} aria-labelledby="term-title">
          <div className="panel-bar">
            <span><DoorOpen size={18} aria-hidden="true" /> {course.code} · {t(course.room)}</span>
            <span className="pos-sim-badge is-real">{t(modality === 'face' ? 'Real face recognition' : 'Real palm recognition')}</span>
          </div>
          <div className="b1attend-term-bar">
            <span><Users size={14} aria-hidden="true" /> {attended}/{total} {t('checked in')}</span>
            {session && <span><Clock size={14} aria-hidden="true" /> {t('Opened')} {format.time(session.openedAt)}</span>}
          </div>
          <div className="panel-body" aria-live="polite">
            <AnimatePresence mode="wait">
              <motion.div key={phase.name === 'result' ? `r-${phase.outcome}` : 'scan'} className="pos-stage" {...anim} transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}>
                {phase.name === 'scan' && (
                  <div>
                    <h2 id="term-title">{t(modality === 'palm' ? 'Show your open palm to the camera' : 'Look at the camera')}</h2>
                    <p className="pos-copy">{t(course.title)}</p>
                    {!phase.busy ? (
                      <div className="pos-palmcap">{modality === 'face'
                        ? <FaceCapture key={phase.attempt} needed={2} onDone={samples => void identify(samples, phase.attempt)} onCancel={onLeave} />
                        : <PalmCapture key={phase.attempt} needed={2} onDone={samples => void identify(samples, phase.attempt)} onCancel={onLeave} />}</div>
                    ) : (
                      <div className={`pos-viewfinder is-${modality}`} data-busy="true">
                        <div className="pos-guide" aria-hidden="true">
                          {modality === 'palm' ? <Hand size={56} strokeWidth={1.2} /> : <ScanFace size={56} strokeWidth={1.2} />}
                        </div>
                        {!reduce && <div className="pos-scanline" aria-hidden="true" />}
                        <p className="pos-vf-status">{t('1:N search across {n} students of this class…').replace('{n}', String(gallery || registered || total))}</p>
                      </div>
                    )}
                    <div className="pos-scan-foot">
                      <div className="pos-modality" role="radiogroup" aria-label={t('Method')}>
                        {(['palm', 'face'] as const).map(m => (
                          <button key={m} type="button" role="radio" aria-checked={modality === m} onClick={() => switchModality(m)}>
                            {m === 'palm' ? <Hand size={16} /> : <ScanFace size={16} />} {t(m === 'palm' ? 'Palm' : 'Face')}
                          </button>
                        ))}
                      </div>
                    </div>
                    <p className="pos-fineprint">{t('Frames are not stored. Only a palm or face crop is sent, and only this class roster is searched.')}</p>
                  </div>
                )}

                {phase.name === 'result' && (
                  <div className={`pos-result b1attend-term-result ${good ? 'is-ok' : 'is-bad'} is-${phase.outcome}`} role={good ? 'status' : 'alert'}>
                    <span className="pos-result-wrap">
                      {good && !reduce && [0, 1, 2].map(i => <span key={i} className="pos-ripple" style={{ animationDelay: `${i * 0.35}s` }} aria-hidden="true" />)}
                      {good ? (
                        <motion.span className="pos-result-icon" initial={reduce ? false : { scale: 0.3, opacity: 0, rotate: -30 }} animate={{ scale: 1, opacity: 1, rotate: 0 }}
                          transition={{ type: 'spring', stiffness: 320, damping: 16 }}>
                          <svg viewBox="0 0 24 24" width="44" height="44" aria-hidden="true"><path className="pos-check" d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                        </motion.span>
                      ) : (
                        <motion.span className="pos-result-icon" initial={reduce ? false : { x: 0 }} animate={reduce ? undefined : { x: [0, -10, 9, -6, 4, 0] }} transition={{ duration: 0.45 }}>
                          {phase.outcome === 'no-match' ? <UserX size={40} /> : <X size={40} />}
                        </motion.span>
                      )}
                    </span>
                    <h2 id="term-title">{t(outcomeTitle[phase.outcome])}</h2>
                    {phase.name_ && (
                      <motion.div className="b1attend-result-person" initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
                        <Avatar name={phase.name_} />
                        <span><strong>{phase.name_}</strong><small>{phase.studentId}</small></span>
                      </motion.div>
                    )}
                    {good && phase.at && (
                      <motion.dl className="pos-receipt" initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
                        <div><dt>{t('Time')}</dt><dd>{format.time(phase.at)}</dd></div>
                        <div><dt>{t('Method')}</dt><dd>{t(phase.method === 'palm' ? 'Palm' : 'Face')}</dd></div>
                        <div><dt>{t('Status')}</dt><dd>{t(phase.outcome === 'late' ? 'Late' : phase.outcome === 'already' ? 'Already recorded' : 'Present')}</dd></div>
                        <div><dt>{t('Match score')}</dt><dd>{phase.score != null ? phase.score.toFixed(3) : '—'}</dd></div>
                      </motion.dl>
                    )}
                    {!good && <p className="pos-copy">{t(phase.outcome === 'error' ? errorHelp[phase.code ?? ''] ?? phase.code ?? '' : failureHelp[phase.outcome] ?? '')}</p>}
                    <span className="b1attend-countdown" aria-hidden="true"><span style={{ animationDuration: `${RESULT_MS}ms` }} /></span>
                    <button className="panel-action" onClick={() => setPhase({ name: 'scan', attempt: nextAttempt(), busy: false })}>
                      <RotateCcw size={16} /> {t(good ? 'Next student' : 'Try again')}
                    </button>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </section>
      </div>

      <div className="pos-side">
        <section className="b1pay-card pos-history b1attend-term-live" aria-labelledby="live-title">
          <h2 id="live-title"><Users size={18} aria-hidden="true" />{t('Class roster')}</h2>
          <dl className="b1attend-term-counts">
            {(['present', 'late', 'waiting'] as const).map(key => <div key={key} className={`is-${key}`}><dt><StatusPill status={key} /></dt><dd>{counts[key]}</dd></div>)}
          </dl>
          <ul className="b1attend-check-list" aria-label={t('Class roster')}>
            {roster.map(id => {
              const r = session?.records[id]
              const checked = r?.status === 'present' || r?.status === 'late'
              return (
                <li key={id} className={checked ? 'is-checked' : undefined}>
                  <span className="b1attend-tick" aria-hidden="true"><Check size={14} strokeWidth={3} /></span>
                  <span>
                    <strong>{findStudent(id, linked)?.name}</strong>
                    <small>{id}{r && <> · <time dateTime={new Date(r.at).toISOString()}>{format.time(r.at)}</time> · <MethodTag method={r.method} /></>}</small>
                  </span>
                  {r ? <StatusPill status={r.status} /> : <span className="b1attend-muted">{t('Not yet')}</span>}
                  <span className="sr-only">{t(checked ? 'Checked' : 'Not yet')}</span>
                </li>
              )
            })}
          </ul>
        </section>
      </div>
    </div>
  )
}
