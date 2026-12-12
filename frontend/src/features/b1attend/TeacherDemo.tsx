import { useEffect } from 'react'
import { ArrowRight, LogOut, Search } from 'lucide-react'
import { useState } from 'react'
import { BackLink } from '../../shared/BackLink'
import { ProductName } from '../../shared/ProductName'
import { signOut, startTeacherDemo, useB1attendSession } from './data/auth'
import { useB1attendTheme } from './data/theme'
import { useB1attendLanguage as useLanguage } from './i18n'
import { coursesOfTeacher, teachers } from './data/mock'
import { Teacher } from './Teacher'
import '../b1pay/wallet/wallet.css'
import '../../shared/product-pages.css'
import './b1attend.css'
import './dash/attend.css'

/**
 * /b1attend/demo-teacher: the instructor side of the demo, separate from the student dashboard
 * (like /b1pay/demo-pos is separate from the wallet). Fictional teachers and classes; nothing here is a student's account.
 */
export function TeacherDemo() {
  const { t } = useLanguage()
  const session = useB1attendSession()
  const theme = useB1attendTheme()
  const [query, setQuery] = useState('')
  const teacherId = session?.role === 'teacher' ? session.teacherId ?? 'T-01' : null
  useEffect(() => { window.scrollTo(0, 0) }, [teacherId])
  // Paint the page and the browser bars with the dashboard colour, as the student dashboard does.
  useEffect(() => {
    document.title = `${t('Teacher demo')} | B1Attend | BioOne`
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    const before = { meta: meta?.content, html: document.documentElement.style.backgroundColor, body: document.body.style.backgroundColor }
    const page = theme === 'light' ? '#f0f6f2' : '#0a1712'
    if (meta) meta.content = page
    document.documentElement.style.backgroundColor = page
    document.body.style.backgroundColor = page
    return () => {
      if (meta && before.meta !== undefined) meta.content = before.meta
      document.documentElement.style.backgroundColor = before.html
      document.body.style.backgroundColor = before.body
    }
  }, [theme, t])
  const initials = (name: string) => name.split(/[\s.]+/).filter(Boolean).map(part => part[0]).slice(0, 2).join('').toUpperCase()
  const found = teachers.filter(teacher => teacher.name.toLowerCase().includes(query.trim().toLowerCase()))

  return (
    <div className="pw ba ba-teacher" data-theme={theme}>
      <header className="pw-top ba-t-top">
        <BackLink fallback="/b1attend"><ProductName name="B1Attend" /></BackLink>
        <div className="pw-top-end">
          {teacherId && (
            <button type="button" className="pw-chip" onClick={() => { void signOut() }}>
              <LogOut size={16} aria-hidden="true" /><span>{t('End demo')}</span>
            </button>
          )}
        </div>
      </header>
      <main className="pw-page ba-t-page">
        {teacherId ? (
          <>
            <div className="ba-t-intro">
              <p className="ba-t-kicker">{t('Demo account')}</p>
              <h1>{session?.name}</h1>
            </div>
            <Teacher teacherId={teacherId} />
          </>
        ) : (
          <>
            <div className="ba-t-intro">
              <p className="ba-t-kicker">{t('Teacher demo')}</p>
              <h1>{t('Pick a teacher')}</h1>
              <p className="ba-t-lead">{t('Pick a teacher and a class, add students by their BioOne student ID, then open attendance: the camera finds them by palm or face.')}</p>
            </div>
            <label className="ba-t-search">
              <Search size={16} aria-hidden="true" />
              <span className="sr-only">{t('Search teachers')}</span>
              <input type="search" value={query} placeholder={t('Search teachers')} onChange={event => setQuery(event.target.value)} />
            </label>
            <ul className="ba-t-picks" aria-label={t('Teacher demo')}>
              {found.map(teacher => {
                const courses = coursesOfTeacher(teacher.id)
                return (
                  <li key={teacher.id}>
                    <button type="button" onClick={() => startTeacherDemo(teacher.id)}>
                      <span className="ba-t-avatar" aria-hidden="true">{initials(teacher.name)}</span>
                      <span className="ba-t-pick-body">
                        <strong>{teacher.name}</strong>
                        <small>{courses.map(item => t(item.title)).join(' · ')}</small>
                      </span>
                      <span className="ba-t-count">{courses.length} {t('classes')}</span>
                      <ArrowRight size={16} aria-hidden="true" />
                    </button>
                  </li>
                )
              })}
              {!found.length && <li className="ba-t-none">{t('No teachers match.')}</li>}
            </ul>
            <p className="ba-t-foot">{t('Demo mode')}</p>
          </>
        )}
      </main>
    </div>
  )
}
