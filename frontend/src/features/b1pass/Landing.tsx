import { useState } from 'react'
import { ArrowRight, Dumbbell, Gamepad2, Hand, Library, Film, KeyRound, Music, ScanFace, ShieldCheck, Store, TicketCheck, Wallet } from 'lucide-react'
import { Link } from 'react-router-dom'
import { BackLink } from '../../shared/BackLink'
import { usePerson } from './data/person'
import { useB1passLanguage } from './i18n'
import './pass.css'

const SAMPLES = [
  { id: 'general', en: 'General', mn: 'Ерөнхий', title: 'CS2 tournament', type: 'Spectator', zone: 'Zone 2', when: 'Sat · 18:00' },
  { id: 'vip', en: 'VIP', mn: 'VIP', title: 'Playtime Festival', type: 'VIP', zone: 'VIP B14', when: 'Fri · 20:00' },
  { id: 'member', en: 'Membership', mn: 'Гишүүнчлэл', title: 'UG Sport', type: 'Premium Membership', zone: '–', when: 'Valid 30 days' },
] as const

/** /b1pass: the product page. Violet accent, one idea per section. Everything here is a fictional demo. */
export function Landing() {
  const { tx } = useB1passLanguage()
  const person = usePerson()
  const [sample, setSample] = useState<(typeof SAMPLES)[number]['id']>('general')
  const current = SAMPLES.find(item => item.id === sample)!
  const open = person ? '/b1pass/dashboard' : '/login?next=/b1pass/dashboard'
  const steps = [
    { icon: Store, en: 'Buy', mn: 'Худалдаж авах', text: tx('Pick an event or membership and pay with B1Pay.', 'Арга хэмжээ эсвэл гишүүнчлэл сонгоод B1Pay-ээр төлнө.') },
    { icon: Wallet, en: 'Keep', mn: 'Хадгалах', text: tx('The pass lands in your wallet. Nothing to print or screenshot.', 'Пасс хэтэвчинд орно. Хэвлэх, дэлгэцийн зураг авах шаардлагагүй.') },
    { icon: Hand, en: 'Walk in', mn: 'Нэвтрэх', text: tx('Show your palm, look at the camera. The gate checks you and the pass.', 'Алгаа харуулж, камер луу харна. Хаалга таныг болон пассыг шалгана.') },
  ]
  const cases = [
    { icon: Music, en: 'Concert and festival', mn: 'Концерт, наадам' }, { icon: Gamepad2, en: 'E-sports events', mn: 'Э-спортын арга хэмжээ' },
    { icon: Film, en: 'Cinema', mn: 'Кино театр' }, { icon: Dumbbell, en: 'Fitness membership', mn: 'Фитнессийн гишүүнчлэл' }, { icon: Library, en: 'Library membership', mn: 'Номын сангийн гишүүнчлэл' },
  ]
  return (
    <main className="pw bp bp-land" data-theme="light">
      <section className="bp-hero" aria-labelledby="bp-h1">
        <div className="bp-hero-copy">
          <BackLink fallback="/#solutions" fixed>{tx('All solutions', 'Бүх шийдлүүд')}</BackLink>
          <p className="bp-kicker"><TicketCheck size={16} aria-hidden="true" /> B1Pass</p>
          <h1 id="bp-h1">{tx('Your identity is your ticket.', 'Таны биометр — таны тасалбар.')}</h1>
          <p className="bp-lead">{tx('Buy a ticket or a membership, keep it in your wallet and walk in with your palm or face. No QR code, no card.', 'Тасалбар, гишүүнчлэл худалдаж аваад хэтэвчиндээ хадгалж, алга эсвэл нүүрээрээ нэвтэрнэ. QR код, карт хэрэггүй.')}</p>
          <ul className="bp-three">
            <li><Store size={18} aria-hidden="true" />{tx('Buy a ticket', 'Тасалбар авах')}</li>
            <li><Wallet size={18} aria-hidden="true" />{tx('Keep your pass', 'Пасс хадгалах')}</li>
            <li><ScanFace size={18} aria-hidden="true" />{tx('Enter by biometrics', 'Биометрээр нэвтрэх')}</li>
          </ul>
          <div className="bp-actions">
            <Link className="bp-btn" to={open}>{person ? tx('Open my dashboard', 'Миний dashboard') : tx('Sign in to buy', 'Нэвтэрч авах')} <ArrowRight size={16} aria-hidden="true" /></Link>
            <Link className="bp-btn is-ghost" to="/b1pass/demo-gate">{tx('Try the demo gate', 'Demo хаалга турших')}</Link>
          </div>
        </div>
        <div className="bp-preview" aria-label={tx('Pass preview', 'Пассын загвар')}>
          <div className="bp-chips" role="tablist" aria-label={tx('Pass type', 'Пассын төрөл')}>
            {SAMPLES.map(item => <button key={item.id} type="button" role="tab" aria-selected={sample === item.id} className="bp-chip" onClick={() => setSample(item.id)}>{tx(item.en, item.mn)}</button>)}
          </div>
          <div className={`bp-sample is-${sample}`} key={sample}>
            <span className="bp-sample-top"><small>{current.type}</small><i>{tx('Active', 'Идэвхтэй')}</i></span>
            <strong>{current.title}</strong>
            <dl className="bp-facts"><div><dt>{tx('When', 'Хэзээ')}</dt><dd>{current.when}</dd></div><div><dt>{tx('Seat / zone', 'Суудал / бүс')}</dt><dd>{current.zone}</dd></div></dl>
            <span className="bp-bio"><ScanFace size={14} aria-hidden="true" />{tx('Biometric entry on', 'Биометрээр нэвтрэх идэвхтэй')}</span>
          </div>
          <p className="pw-fine">{tx('Fictional pass, for illustration.', 'Зохиомол пасс, жишээ.')}</p>
        </div>
      </section>

      <section className="bp-band" aria-labelledby="bp-how">
        <h2 id="bp-how">{tx('How it works', 'Хэрхэн ажилладаг вэ')}</h2>
        <ol className="bp-how">{steps.map(({ icon: Icon, en, mn, text }, index) => (
          <li key={en}><span className="bp-num">{index + 1}</span><Icon size={22} aria-hidden="true" /><strong>{tx(en, mn)}</strong><p>{text}</p></li>
        ))}</ol>
      </section>

      <section className="bp-band" aria-labelledby="bp-use">
        <h2 id="bp-use">{tx('One pass, many doors', 'Нэг пасс, олон хаалга')}</h2>
        <p className="bp-lead">{tx('Event tickets and fitness memberships work today. The rest follow the same design.', 'Арга хэмжээний тасалбар, фитнессийн гишүүнчлэл одоо ажиллана. Бусад нь ижил зарчмаар нэмэгдэнэ.')}</p>
        <ul className="bp-cases">{cases.map(({ icon: Icon, en, mn }, index) => <li key={en} className={index < 2 || index === 3 ? 'is-live' : ''}><Icon size={20} aria-hidden="true" />{tx(en, mn)}<small>{index < 2 || index === 3 ? tx('Demo', 'Demo') : tx('Planned', 'Төлөвлөсөн')}</small></li>)}</ul>
      </section>

      <section className="bp-band" aria-labelledby="bp-why">
        <h2 id="bp-why">{tx('Why guests like it', 'Яагаад тохиромжтой вэ')}</h2>
        <ul className="bp-benefits">
          <li><strong>{tx('Nothing to lose', 'Алдах зүйлгүй')}</strong><p>{tx('Your palm cannot be forgotten at home or sold on.', 'Алгыг гэртээ мартах, дамжуулж зарах боломжгүй.')}</p></li>
          <li><strong>{tx('A shorter queue', 'Богино дараалал')}</strong><p>{tx('Staff stop scanning codes and check only the exceptions.', 'Ажилтан код уншуулахаа больж, зөвхөн онцгой тохиолдлыг шалгана.')}</p></li>
          <li><strong>{tx('One ticket, one entry', 'Нэг тасалбар — нэг нэвтрэлт')}</strong><p>{tx('A used ticket cannot be used again, even at another gate.', 'Ашигласан тасалбарыг өөр хаалгаар дахин ашиглах боломжгүй.')}</p></li>
        </ul>
      </section>

      <section className="bp-band bp-secure" aria-labelledby="bp-sec">
        <h2 id="bp-sec"><ShieldCheck size={22} aria-hidden="true" />{tx('Security and privacy', 'Аюулгүй байдал ба нууцлал')}</h2>
        <ul>
          <li>{tx('Recognition happens only with your consent, and only against people who hold a pass for that event.', 'Таны зөвшөөрлөөр, зөвхөн тухайн арга хэмжээний пасстай хүмүүсийн дунд хийгдэнэ.')}</li>
          <li>{tx('Recognition alone never opens a door: the pass is checked too.', 'Таньсан нь дангаараа хаалга нээхгүй: пассыг мөн шалгана.')}</li>
          <li>{tx('Entry logs keep no photo and no biometric data.', 'Бүртгэлд зураг, биометрийн мэдээлэл хадгалагдахгүй.')}</li>
          <li>{tx('If recognition fails, staff can verify you by hand.', 'Танилт амжилтгүй бол ажилтан гараар шалгана.')}</li>
          <li>{tx('This demo does not claim liveness or anti-spoofing checks.', 'Энэ demo амьд байдал, хуурамчаас хамгаалах шалгалт хийдэг гэж мэдэгдэхгүй.')}</li>
        </ul>
      </section>

      <section className="bp-cta" aria-labelledby="bp-cta">
        <h2 id="bp-cta">{tx('See it from both sides', 'Хоёр талаас нь үзэх')}</h2>
        <p>{tx('Buy a pass as a guest, then open the gate as the organizer. Fictional events, demo money.', 'Зочноор пасс аваад, зохион байгуулагчаар хаалгаа нээж үзээрэй. Зохиомол арга хэмжээ, demo мөнгө.')}</p>
        <div className="bp-actions">
          <Link className="bp-btn" to={open}>{tx('Open dashboard', 'Dashboard нээх')}</Link>
          <Link className="bp-btn is-ghost" to="/b1pass/demo-organizer"><KeyRound size={16} aria-hidden="true" />{tx('Organizer demo', 'Зохион байгуулагчийн demo')}</Link>
        </div>
      </section>
    </main>
  )
}
