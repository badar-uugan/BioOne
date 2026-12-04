import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ArrowLeft, Check, CameraOff, Clock, DoorOpen, Hand, LockOpen, RotateCcw, ScanFace, SlidersHorizontal, UserX, Users, X } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { PalmCapture } from '../../account/PalmCapture'
import { FaceCapture } from '../../account/FaceCapture'
import { courses, findCourse, findTeacher, students, type Course, type Modality } from '../data/mock'
import { checkIn, findStudent, openSession, openSessionFor, rosterOf, summarize, useLinked, useSessions } from '../data/store'
import { useFormat } from '../format'
import { useB1idLanguage as useLanguage } from '../i18n'
import { Avatar, MethodTag, Schedule, StatusPill } from '../ui'
import { useCamera } from '../useCamera'
import { identifyPalm, palmBackendAvailable } from './realPalm'
import { feedback, type VoiceLine } from './voice'

type Outcome = 'ok' | 'late' | 'already' | 'not-enrolled' | 'closed' | 'no-match'
type Phase =
  | { name: 'scan'; attempt: number; busy: boolean }
  | { name: 'result'; outcome: Outcome; method: Modality; name_?: string; studentId?: string; at?: number; score?: number }

const HOLD_MS = 2000 // simulated scan: how long the guide is held before the frame "is taken"
const MATCH_MS = 900 // simulated matching time
const RESULT_MS = 4200 // result screen goes back to scanning on its own, like a real door terminal
const UNKNOWN = '__unknown__'
let attemptSeq = 1
const nextAttempt = () => ++attemptSeq // a new scan attempt restarts the capture / hold timer

const outcomeLine: Record<Outcome, VoiceLine> = {
  ok: 'checked_in', late: 'late', already: 'already', 'not-enrolled': 'not_enrolled', closed: 'closed', 'no-match': 'not_recognized',
}
const outcomeTitle: Record<Outcome, string> = {
  ok: 'Checked in', late: 'Checked in · late', already: 'Already checked in',
  'not-enrolled': 'Not on this class roster', closed: 'Check-in is closed', 'no-match': 'Not recognised',
}

export function Terminal() {
  const [params, setParams] = useSearchParams()
  const sessions = useSessions()
  const course = findCourse(params.get('course'))
  const open = course ? openSessionFor(sessions, course.id) : undefined
  const choose = (id: string | null) => setParams(id ? { course: id } : {}, { replace: true })
  if (!course || !open) return <ClassPicker closedCourse={course} onPick={choose} />
  return <Scanner key={open.id} course={course} onLeave={() => choose(null)} />
}

/** Step 1: the terminal is set to one open class session. */
function ClassPicker({ closedCourse, onPick }: { closedCourse?: Course; onPick: (id: string) => void }) {
  const { t } = useLanguage()
  const sessions = useSessions()
  const linked = useLinked()
  return (
    <div className="b1id-term-pick">
      {closedCourse && <p className="b1id-notice" role="status">{t('Check-in for {course} was closed. Pick another class.').replace('{course}', closedCourse.code)}</p>}
      <section className="service-panel attendance-panel" aria-labelledby="pick-title">
        <div className="panel-bar"><span><DoorOpen size={18} aria-hidden="true" /> {t('Classroom terminal')}</span><span>{t('Team demo')}</span></div>
        <div className="panel-body">
          <h2 id="pick-title">{t('Which class is this terminal for?')}</h2>
          <p className="b1id-muted">{t('The teacher opens check-in from the dashboard. Students then scan here, one after another.')}</p>
          <ul className="b1id-class-cards">
            {courses.map(course => {
              const live = openSessionFor(sessions, course.id)
              return (
                <li key={course.id} className={live ? 'is-active' : undefined}>
                  <div>
                    <p className="course-code">{course.code} · {findTeacher(course.teacherId)?.name}</p>
                    <strong>{t(course.title)}</strong>
                    <small><Schedule course={course} /> · {rosterOf(course, linked).length} {t('students')}</small>
                  </div>
                  {live
                    ? <button type="button" className="b1id-btn" onClick={() => onPick(course.id)}>{t('Use this class')}</button>
                    : <button type="button" className="b1id-btn is-outline" title={t('Operator shortcut for demos: normally the teacher opens check-in.')}
                        onClick={() => { openSession(course.id); onPick(course.id) }}>
                        <LockOpen size={15} aria-hidden="true" />{t('Open now (demo)')}
                      </button>}
                </li>
              )
            })}
          </ul>
        </div>
      </section>
    </div>
  )
}

/** Step 2: continuous scanning for one open session. */
export function Scanner({ course, onLeave }: { course: Course; onLeave: () => void }) {
  const { t, language } = useLanguage()
  const format = useFormat()
  const reduce = useReducedMotion()
  const sessions = useSessions()
  const linked = useLinked()
  const session = openSessionFor(sessions, course.id)
  const roster = rosterOf(course, linked)
  const realIds = useMemo(() => linked.filter(s => s.courseIds.includes(course.id)).map(s => s.userId), [linked, course.id])
  const { counts, attended, total } = summarize(session, roster)
  const outsider = students.find(s => !roster.includes(s.id))?.id ?? '25B1NUM9071' // for the "not on this roster" screen
  const { attach, state: cameraState, start, stop } = useCamera()

  const [phase, setPhase] = useState<Phase>({ name: 'scan', attempt: 1, busy: false })
  const [modality, setModality] = useState<Modality>('palm')
  const [subject, setSubject] = useState<string>(roster[0] ?? UNKNOWN)
  const [noCamera, setNoCamera] = useState(false)
  const [backend, setBackend] = useState(false)
  const [preferReal, setPreferReal] = useState(true)
  const [gallery, setGallery] = useState(0)
  const real = backend && preferReal && realIds.length > 0 // palm and face both have a real model
  const live = useRef({ subject, modality, language })
  useEffect(() => { live.current = { subject, modality, language } })

  useEffect(() => {
    let alive = true
    void palmBackendAvailable().then(ok => { if (alive) setBackend(ok) })
    return () => { alive = false }
  }, [])

  // Greet once when the terminal is set to this class.
  useEffect(() => { feedback.prompt('place_palm', live.current.language) }, [])

  // Simulated mode shows a plain camera preview; real palm mode lets PalmCapture own the camera.
  const wantCamera = phase.name === 'scan' && !real && !noCamera
  useEffect(() => {
    if (wantCamera) void start()
    else stop()
  }, [wantCamera, start, stop])
  const cameraFailed = cameraState === 'denied' || cameraState === 'unavailable'

  const finish = useCallback((outcome: Outcome, method: Modality, studentId?: string, extra: { at?: number; score?: number } = {}) => {
    const lang = live.current.language
    if (outcome === 'ok' || outcome === 'late') feedback.success(outcome === 'late', lang)
    else if (outcome === 'already') feedback.info('already', lang)
    else feedback.failure(outcomeLine[outcome], lang)
    setPhase({ name: 'result', outcome, method, studentId, name_: studentId ? findStudent(studentId)?.name : undefined, ...extra })
  }, [])

  const record = useCallback((studentId: string, method: Modality, score?: number) => {
    const result = checkIn(course.id, studentId, method)
    if (result.kind === 'ok') return finish(result.status === 'late' ? 'late' : 'ok', method, studentId, { at: result.at, score })
    if (result.kind === 'already') return finish('already', method, studentId, { at: result.at, score })
    return finish(result.kind, method, studentId, { score })
  }, [course.id, finish])

  // Simulated recognition: the operator chooses who is standing at the terminal.
  const simulate = useCallback(async (attempt: number) => {
    feedback.scan()
    setPhase({ name: 'scan', attempt, busy: true })
    await new Promise(resolve => setTimeout(resolve, MATCH_MS))
    const { subject: who, modality: how } = live.current
    if (who === UNKNOWN) return finish('no-match', how)
    record(who, how, 0.9 + Math.random() * 0.08)
  }, [finish, record])

  // Real palm or face: MediaPipe crops go to the backend, which searches only this class's real accounts.
  const identify = useCallback(async (samples: string[], attempt: number) => {
    feedback.scan()
    setPhase({ name: 'scan', attempt, busy: true })
    const how = live.current.modality
    const result = await identifyPalm(samples, realIds, how)
    setGallery(result.gallerySize)
    if (!result.matched) return finish('no-match', how, undefined, { score: result.score ?? undefined })
    const student = linked.find(s => s.userId === result.userId)
    if (!student) return finish('not-enrolled', how)
    record(student.id, how, result.score)
  }, [finish, linked, realIds, record])

  const ready = phase.name === 'scan' && !phase.busy && !real && (noCamera || cameraFailed || cameraState === 'on')
  const attemptKey = phase.name === 'scan' ? phase.attempt : 0
  useEffect(() => {
    if (!ready) return
    const timer = setTimeout(() => void simulate(attemptKey), HOLD_MS)
    return () => clearTimeout(timer)
  }, [ready, attemptKey, simulate])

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
    <div className="pos-grid b1id-term">
      <div className="pos-device">
        <section className={`service-panel pay-panel pos-terminal b1id-term-panel is-${phase.name}`} aria-labelledby="term-title">
          <div className="panel-bar">
            <span><DoorOpen size={18} aria-hidden="true" /> {course.code} · {t(course.room)}</span>
            <span className={`pos-sim-badge${real ? ' is-real' : ''}`}>{t(real ? (modality === 'face' ? 'Real face recognition' : 'Real palm recognition') : 'Simulated recognition')}</span>
          </div>
          <div className="b1id-term-bar">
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
                    {real && !phase.busy ? (
                      <div className="pos-palmcap">{modality === 'face'
                        ? <FaceCapture key={phase.attempt} needed={2} onDone={samples => void identify(samples, phase.attempt)} onCancel={onLeave} />
                        : <PalmCapture key={phase.attempt} needed={2} onDone={samples => void identify(samples, phase.attempt)} onCancel={onLeave} />}</div>
                    ) : (
                      <div className={`pos-viewfinder is-${modality}`} data-busy={phase.busy}>
                        {real ? null : noCamera || cameraFailed
                          ? <p className="pos-nocam"><CameraOff size={22} aria-hidden="true" />{t('No camera: recognition is simulated (demo only).')}</p>
                          : <video ref={attach} muted playsInline aria-hidden="true" />}
                        <div className="pos-guide" aria-hidden="true">
                          {modality === 'palm' ? <Hand size={56} strokeWidth={1.2} /> : <ScanFace size={56} strokeWidth={1.2} />}
                        </div>
                        {!reduce && <div className="pos-scanline" aria-hidden="true" />}
                        {ready && !reduce && (
                          <svg key={phase.attempt} className="pos-hold" viewBox="0 0 40 40" aria-hidden="true">
                            <circle cx="20" cy="20" r="17" style={{ animationDuration: `${HOLD_MS}ms` }} />
                          </svg>
                        )}
                        <p className="pos-vf-status">
                          {phase.busy
                            ? t('1:N search across {n} students of this class…').replace('{n}', String(real ? gallery || realIds.length : roster.length))
                            : t('Hold still…')}
                        </p>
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
                      {!real && !noCamera && !cameraFailed && <button className="panel-link" onClick={() => setNoCamera(true)}><CameraOff size={15} /> {t('Continue without camera')}</button>}
                    </div>
                    <p className="pos-fineprint">{t('Frames are not stored. Only a palm or face crop is sent for real recognition.')}</p>
                  </div>
                )}

                {phase.name === 'result' && (
                  <div className={`pos-result b1id-term-result ${good ? 'is-ok' : 'is-bad'} is-${phase.outcome}`} role={good ? 'status' : 'alert'}>
                    <span className="pos-result-wrap">
                      {good && !reduce && [0, 1, 2].map(i => <span key={i} className="pos-ripple" style={{ animationDelay: `${i * 0.35}s` }} aria-hidden="true" />)}
                      {good ? (
                        <motion.span className="pos-result-icon" initial={reduce ? false : { scale: 0.3, opacity: 0, rotate: -30 }} animate={{ scale: 1, opacity: 1, rotate: 0 }}
                          transition={{ type: 'spring', stiffness: 320, damping: 16 }}>
                          <svg viewBox="0 0 24 24" width="44" height="44" aria-hidden="true"><path className="pos-check" d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                        </motion.span>
                      ) : (
                        <motion.span className="pos-result-icon" initial={reduce ? false : { x: 0 }} animate={reduce ? undefined : { x: [0, -10, 9, -6, 4, 0] }} transition={{ duration: 0.45 }}>
                          {phase.outcome === 'not-enrolled' ? <UserX size={40} /> : <X size={40} />}
                        </motion.span>
                      )}
                    </span>
                    <h2 id="term-title">{t(outcomeTitle[phase.outcome])}</h2>
                    {phase.name_ && (
                      <motion.div className="b1id-result-person" initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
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
                    {!good && <p className="pos-copy">{t(failureHelp[phase.outcome] ?? '')}</p>}
                    <span className="b1id-countdown" aria-hidden="true"><span style={{ animationDuration: `${RESULT_MS}ms` }} /></span>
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
        <section className="b1pay-card pos-operator" aria-labelledby="op-title">
          <h2 id="op-title"><SlidersHorizontal size={18} aria-hidden="true" />{t('Operator · simulation')}</h2>
          {backend && (
            <div className="pos-recog" role="radiogroup" aria-label={t('Recognition')}>
              <button type="button" role="radio" aria-checked={preferReal} onClick={() => setPreferReal(true)}>{t('Real palm or face (BioOne backend)')}</button>
              <button type="button" role="radio" aria-checked={!preferReal} onClick={() => setPreferReal(false)}>{t('Simulated')}</button>
            </div>
          )}
          {real
            ? <p className="b1pay-muted">{t('MediaPipe crops the palm or face in the browser and the backend searches only the real accounts on this class roster (1:N).')}</p>
            : <p className="b1pay-muted">{backend && preferReal && !realIds.length
                ? t('No real BioOne account is on this roster yet. Sign in to B1ID once as a registered student to join the demo classes.')
                : t('The team picks who stands at the terminal. The check-in, late rule and roster update are real on the demo store.')}</p>}
          {!real && (
            <label className="pos-subject">{t('Who is at the terminal? (simulation only)')}
              <select value={subject} onChange={event => setSubject(event.target.value)}>
                {roster.map(id => <option key={id} value={id}>{findStudent(id, linked)?.name} · {id}</option>)}
                <option value={outsider}>{t('Student from another class')}</option>
                <option value={UNKNOWN}>{t('Unknown person')}</option>
              </select>
            </label>
          )}
          <button type="button" className="b1id-ghost" onClick={onLeave}><ArrowLeft size={15} aria-hidden="true" />{t('Change class')}</button>
        </section>

        <section className="b1pay-card pos-history b1id-term-live" aria-labelledby="live-title">
          <h2 id="live-title"><Users size={18} aria-hidden="true" />{t('Class roster')}</h2>
          <dl className="b1id-term-counts">
            {(['present', 'late', 'waiting'] as const).map(key => <div key={key} className={`is-${key}`}><dt><StatusPill status={key} /></dt><dd>{counts[key]}</dd></div>)}
          </dl>
          <ul className="b1id-check-list" aria-label={t('Class roster')}>
            {roster.map(id => {
              const r = session?.records[id]
              const checked = r?.status === 'present' || r?.status === 'late'
              return (
                <li key={id} className={checked ? 'is-checked' : undefined}>
                  <span className="b1id-tick" aria-hidden="true"><Check size={14} strokeWidth={3} /></span>
                  <span>
                    <strong>{findStudent(id, linked)?.name}</strong>
                    <small>{id}{r && <> · <time dateTime={new Date(r.at).toISOString()}>{format.time(r.at)}</time> · <MethodTag method={r.method} /></>}</small>
                  </span>
                  {r ? <StatusPill status={r.status} /> : <span className="b1id-muted">{t('Not yet')}</span>}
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

const failureHelp: Partial<Record<Outcome, string>> = {
  'no-match': 'Hold your palm flat and closer, or try your face.',
  'not-enrolled': 'Check the room number, or ask your teacher to add you to the class.',
  closed: 'Ask your teacher to open check-in again.',
}
