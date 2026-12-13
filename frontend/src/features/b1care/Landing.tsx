import { ArrowRight, CalendarCheck, ClipboardList, Eye, HeartPulse, Hand, ScanFace, ShieldCheck, Stethoscope, UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { BackLink } from '../../shared/BackLink'
import { usePerson } from '../b1pass/data/person'
import { useCareLanguage } from './i18n'
import './care.css'

/** /b1care: the product page. Teal accent, one idea per section. Everything here is a fictional demo. */
export function Landing() {
  const { tx } = useCareLanguage()
  const person = usePerson()
  const open = person ? '/b1care/dashboard' : '/login?next=/b1care/dashboard'
  const steps = [
    { icon: CalendarCheck, en: 'Book', mn: 'Захиалах', text: tx('Pick a doctor and a free time online.', 'Эмч, сул цагаа онлайнаар сонгоно.') },
    { icon: Hand, en: 'Check in', mn: 'Бүртгүүлэх', text: tx('At the clinic, show your palm and look at the camera. No forms, no ID card.', 'Эмнэлэгт алгаа харуулж, камер луу харна. Бланк, үнэмлэх хэрэггүй.') },
    { icon: Stethoscope, en: 'See the doctor', mn: 'Эмчид үзүүлэх', text: tx('The doctor sees you in their queue and writes the visit record.', 'Эмч таныг дараалалдаа харж, үзлэгийн бүртгэлийг бичнэ.') },
    { icon: ClipboardList, en: 'Keep your history', mn: 'Түүхээ хадгалах', text: tx('Your record and prescription appear in your portal.', 'Үзлэгийн түүх, эмийн жор таны портал дээр харагдана.') },
  ]
  const cases = [
    { icon: UserRound, en: 'General practice', mn: 'Ерөнхий мэргэжлийн эмч' }, { icon: HeartPulse, en: 'Internal medicine', mn: 'Дотор' }, { icon: Eye, en: 'Ophthalmology', mn: 'Нүд' },
  ]
  return (
    <main className="pw bc bc-land" data-theme="light">
      <section className="bc-hero" aria-labelledby="bc-h1">
        <div className="bc-hero-copy">
          <BackLink fallback="/#solutions" fixed>{tx('All solutions', 'Бүх шийдлүүд')}</BackLink>
          <p className="bc-kicker"><HeartPulse size={16} aria-hidden="true" /> B1Care</p>
          <h1 id="bc-h1">{tx('Your Identity. Connected Healthcare.', 'Таны биометр — эрүүл мэндийн үйлчилгээтэй холбогдох түлхүүр.')}</h1>
          <p className="bc-lead">{tx('Book a visit, check in with your palm and face, see your doctor and keep your visit history in one place. The biometric only confirms who you are.', 'Цаг захиалж, алга болон нүүрээрээ бүртгүүлж, эмчид үзүүлээд, үзлэгийн түүхээ нэг дор хадгална. Биометр нь зөвхөн таныг таньдаг.')}</p>
          <ul className="bc-three">
            <li><CalendarCheck size={18} aria-hidden="true" />{tx('Book online', 'Онлайн захиалга')}</li>
            <li><ScanFace size={18} aria-hidden="true" />{tx('Check in by biometrics', 'Биометрээр бүртгэл')}</li>
            <li><ClipboardList size={18} aria-hidden="true" />{tx('Visit history', 'Үзлэгийн түүх')}</li>
          </ul>
          <div className="bc-actions">
            <Link className="bc-btn" to={open}>{person ? tx('Open my portal', 'Миний портал') : tx('Sign in to book', 'Нэвтэрч захиалах')} <ArrowRight size={16} aria-hidden="true" /></Link>
            <Link className="bc-btn is-ghost" to="/b1care/demo-clinic">{tx('Try the demo clinic', 'Demo эмнэлэг турших')}</Link>
          </div>
        </div>
        <div className="bc-preview" aria-label={tx('Patient portal preview', 'Өвчтөний портал, жишээ')}>
          <div className="bc-sample">
            <span className="bc-sample-top"><small>{tx('Upcoming appointment', 'Ойрын цаг захиалга')}</small><i>{tx('Checked in', 'Бүртгүүлсэн')}</i></span>
            <strong>{tx('Dr. Anu Bold · General Practitioner', 'Dr. Anu Bold · Ерөнхий мэргэжлийн эмч')}</strong>
            <dl className="bc-facts"><div><dt>{tx('Time', 'Цаг')}</dt><dd>09:30</dd></div><div><dt>{tx('Room', 'Өрөө')}</dt><dd>101</dd></div><div><dt>{tx('Queue number', 'Дугаар')}</dt><dd>3</dd></div></dl>
            <span className="bc-bio"><ScanFace size={14} aria-hidden="true" />{tx('Palm and face check-in on', 'Алга, нүүрээр бүртгүүлэх идэвхтэй')}</span>
          </div>
          <p className="pw-fine">{tx('Fictional example.', 'Зохиомол жишээ.')}</p>
        </div>
      </section>

      <section className="bc-band" aria-labelledby="bc-how">
        <h2 id="bc-how">{tx('How it works', 'Хэрхэн ажилладаг вэ')}</h2>
        <ol className="bc-how bc-how-4">{steps.map(({ icon: Icon, en, mn, text }, index) => (
          <li key={en}><span className="bc-num">{index + 1}</span><Icon size={22} aria-hidden="true" /><strong>{tx(en, mn)}</strong><p>{text}</p></li>
        ))}</ol>
      </section>

      <section className="bc-band" aria-labelledby="bc-use">
        <h2 id="bc-use">{tx('One clinic, three doctors', 'Нэг эмнэлэг, гурван эмч')}</h2>
        <p className="bc-lead">{tx('The demo runs BioOne Medical Center with three fictional doctors. Each has a schedule, a live queue and a record form.', 'Demo нь BioOne Medical Center-ийн гурван зохиомол эмчтэй. Эмч бүр хуваарьтай, шууд дараалалтай, үзлэгийн бүртгэлийн маягттай.')}</p>
        <ul className="bc-cases">{cases.map(({ icon: Icon, en, mn }) => <li key={en} className="is-live"><Icon size={20} aria-hidden="true" />{tx(en, mn)}<small>Demo</small></li>)}</ul>
      </section>

      <section className="bc-band" aria-labelledby="bc-why">
        <h2 id="bc-why">{tx('Why patients and clinics like it', 'Яагаад тохиромжтой вэ')}</h2>
        <ul className="bc-benefits">
          <li><strong>{tx('No paperwork', 'Бланкгүй')}</strong><p>{tx('Your identity is confirmed at the kiosk, so reception stops retyping details.', 'Киоскт таныг таньдаг тул ресепшн мэдээллийг дахин бичихгүй.')}</p></li>
          <li><strong>{tx('A live queue', 'Шууд дараалал')}</strong><p>{tx('The doctor sees who has arrived the moment they check in.', 'Эмч өвчтөн бүртгүүлмэгц дараалалд харна.')}</p></li>
          <li><strong>{tx('Your history, yours', 'Түүх таных')}</strong><p>{tx('Records and prescriptions sit in your own portal. Only you and the doctor of a live visit can read them.', 'Үзлэгийн түүх, жор таны порталд. Зөвхөн та болон идэвхтэй үзлэгийн эмч уншина.')}</p></li>
        </ul>
      </section>

      <section className="bc-band bc-secure" aria-labelledby="bc-sec">
        <h2 id="bc-sec"><ShieldCheck size={22} aria-hidden="true" />{tx('Privacy and security', 'Нууцлал ба аюулгүй байдал')}</h2>
        <ul>
          <li>{tx('Biometrics only confirm identity. They never open your medical records by themselves.', 'Биометр нь зөвхөн таниулна. Дангаараа эмнэлгийн түүхийг нээхгүй.')}</li>
          <li>{tx('The kiosk searches only patients who booked at that clinic today and agreed to biometric check-in.', 'Киоск зөвхөн өнөөдөр тэр эмнэлэгт цаг захиалж, биометрээр бүртгүүлэхийг зөвшөөрсөн хүмүүсийн дунд хайна.')}</li>
          <li>{tx('The kiosk shows a masked name, time, doctor and room. No diagnosis or history.', 'Киоск нууцлагдсан нэр, цаг, эмч, өрөөг л харуулна. Онош, түүх харуулахгүй.')}</li>
          <li>{tx('Every read of a medical record is logged. Raw photos are never stored.', 'Эмнэлгийн түүхийг уншсан бүр бүртгэгдэнэ. Зураг хадгалагдахгүй.')}</li>
          <li>{tx('If recognition fails, reception checks you in by hand.', 'Танилт амжилтгүй бол ресепшн гараар бүртгэнэ.')}</li>
          <li>{tx('AI never diagnoses or prescribes. All data is fictional; this is not a medical device and makes no compliance claim.', 'AI онош тавих, жор бичихгүй. Бүх өгөгдөл зохиомол; эмнэлгийн төхөөрөмж биш бөгөөд стандарт хангасан гэж мэдэгдэхгүй.')}</li>
        </ul>
      </section>

      <section className="bc-cta" aria-labelledby="bc-cta">
        <h2 id="bc-cta">{tx('See both sides', 'Хоёр талаас нь үзэх')}</h2>
        <p>{tx('Book a visit as a patient, check in at the kiosk, then open the doctor’s queue.', 'Өвчтөнөөр цаг захиалаад, киоскт бүртгүүлж, эмчийн дараалал руу орж үзээрэй.')}</p>
        <div className="bc-actions">
          <Link className="bc-btn" to={open}>{tx('Open portal', 'Портал нээх')}</Link>
          <Link className="bc-btn is-ghost" to="/b1care/demo-doctor"><Stethoscope size={16} aria-hidden="true" />{tx('Doctor demo', 'Эмчийн demo')}</Link>
        </div>
      </section>
    </main>
  )
}
