import { useEffect, useState } from 'react'
import { ArrowRight, LogOut, ScanLine } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { BackLink } from '../../../shared/BackLink'
import { ProductName } from '../../../shared/ProductName'
import { orgs } from '../data/store'
import { setTheme, useB1passTheme } from '../data/theme'
import { categoryLabel } from '../format'
import { useB1passLanguage } from '../i18n'
import { Cover, GlassCard } from '../ui'
import { OrganizerDashboard } from './OrganizerDashboard'
import '../../b1pay/wallet/wallet.css'
import '../../../shared/product-pages.css'
import '../pass.css'

/** /b1pass/demo-organizer: pick one of three fictional organizers; /b1pass/demo-organizer/:id opens its dashboard.
    A demo picker only: it is not an account and grants nothing outside this demo page. */
export function OrganizerDemo() {
  const { tx } = useB1passLanguage()
  const theme = useB1passTheme()
  const { id } = useParams()
  const navigate = useNavigate()
  const org = orgs.find(item => item.id === id)
  const [initial] = useState(theme)
  useEffect(() => { document.title = `${tx('Organizer demo', 'Зохион байгуулагчийн demo')} | B1Pass | BioOne` }, [tx])
  useEffect(() => { window.scrollTo(0, 0) }, [id])
  return (
    <div className="pw bp bp-organizer" data-theme={theme ?? initial}>
      <header className="pw-top bp-t-top">
        <BackLink fallback="/b1pass" fixed><ProductName name="B1Pass" /></BackLink>
        <div className="pw-top-end">
          <button type="button" className="pw-chip" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? tx('Light', 'Гэрэл') : tx('Dark', 'Харанхуй')}</button>
          {org && <button type="button" className="pw-chip" onClick={() => navigate('/b1pass/demo-organizer')}><LogOut size={16} aria-hidden="true" /><span>{tx('End demo', 'Demo дуусгах')}</span></button>}
        </div>
      </header>
      <main className="pw-page bp-t-page">
        {org ? <OrganizerDashboard org={org} /> : (
          <>
            <div className="bp-t-intro">
              <p className="bp-kicker">{tx('Organizer demo', 'Зохион байгуулагчийн demo')}</p>
              <h1>{tx('Pick an organizer', 'Зохион байгуулагч сонгох')}</h1>
              <p className="bp-lead">{tx('Six demo venues. Open one to see who bought a pass, and open its gate. Every number is counted from real purchases and gate scans.', 'Зургаан demo байгууллага. Нэгийг нээж хэн пасс авсныг харах, хаалгыг нээх боломжтой. Бүх тоо бодит худалдан авалт, хаалганы уншилтаас тоологдоно.')}</p>
            </div>
            <ul className="bp-picks" aria-label={tx('Organizers', 'Байгууллагууд')}>
              {orgs.map(item => (
                <li key={item.id}><Link to={`/b1pass/demo-organizer/${item.id}`}>
                  <GlassCard className="pw-card bp-pick" interactive>
                    <Cover category={item.category} image={item.image} />
                    <span className="bp-row-main"><strong>{item.name}</strong><small>{tx(...categoryLabel[item.category])}</small></span>
                    <ArrowRight size={16} aria-hidden="true" />
                  </GlassCard>
                </Link></li>
              ))}
            </ul>
            <p className="pw-fine"><ScanLine size={12} aria-hidden="true" /> {tx('Demo only: fictional organizations, no real sign-in is bypassed.', 'Зөвхөн demo: зохиомол байгууллага, жинхэнэ нэвтрэлтийг тойрохгүй.')}</p>
          </>
        )}
      </main>
    </div>
  )
}
