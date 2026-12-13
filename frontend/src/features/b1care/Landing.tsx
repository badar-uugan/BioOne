import { ClipboardList, HeartPulse, ScanFace, ShieldCheck, Stethoscope, CalendarCheck } from 'lucide-react'
import { MinimalLanding } from '../../shared/MinimalLanding'
import { usePerson } from '../b1pass/data/person'
import { useCareLanguage } from './i18n'

/** /b1care: the product page, the same layout as B1Pay and B1Attend. Everything here is a fictional demo. */
export function Landing() {
  const { tx } = useCareLanguage()
  const person = usePerson()
  const open = person ? '/b1care/dashboard' : '/login?next=/b1care/dashboard'
  return (
    <MinimalLanding
      tone="care"
      name="B1Care"
      icon={HeartPulse}
      back={tx('All solutions', 'Бүх шийдлүүд')}
      tagline={tx('Your identity. Connected healthcare.', 'Таны биометр — эрүүл мэндийн үйлчилгээтэй холбогдох түлхүүр.')}
      description={tx('Book a visit, check in with your palm and face, see your doctor and keep your visit history in one place. The biometric only confirms who you are.', 'Цаг захиалж, алга болон нүүрээрээ бүртгүүлж, эмчид үзүүлээд, үзлэгийн түүхээ нэг дор хадгална. Биометр нь зөвхөн таныг таниулна.')}
      registerLabel={tx('Register', 'Бүртгүүлэх')}
      registerTo="/register"
      panel={{
        title: tx('Why B1Care', 'Яагаад B1Care гэж'),
        badge: tx('Demo', 'Демо'),
        benefits: [
          { icon: CalendarCheck, title: tx('No paperwork', 'Бланкгүй'), text: tx('Your identity is confirmed at the kiosk, so reception stops retyping details.', 'Киоскт таныг таньдаг тул ресепшн мэдээллийг дахин бичихгүй.') },
          { icon: Stethoscope, title: tx('A live queue', 'Шууд дараалал'), text: tx('The doctor sees who has arrived the moment they check in.', 'Эмч өвчтөн бүртгүүлмэгц дараалалд харна.') },
          { icon: ClipboardList, title: tx('Your history, yours', 'Түүх таных'), text: tx('Records and prescriptions sit in your own portal. Only you and the doctor of a live visit can read them.', 'Үзлэгийн түүх, жор таны порталд. Зөвхөн та болон идэвхтэй үзлэгийн эмч уншина.') },
          { icon: ShieldCheck, title: tx('Biometrics only confirm identity', 'Биометр зөвхөн таниулна'), text: tx('A match never opens a medical record by itself. AI never diagnoses or prescribes.', 'Танилт дангаараа эмнэлгийн түүхийг нээхгүй. AI онош тавих, жор бичихгүй.') },
        ],
        primary: { to: open, label: person ? tx('Open my portal', 'Миний портал') : tx('Sign in to book', 'Нэвтэрч захиалах') },
        secondary: person ? undefined : { to: '/register', label: tx('Create an account', 'Бүртгэл үүсгэх') },
        demos: [
          { icon: ScanFace, to: '/b1care/demo-clinic', title: tx('Try the demo clinic', 'Demo эмнэлэг турших'), text: tx('Check in at the kiosk with your palm and face.', 'Киоскт алга, нүүрээрээ бүртгүүлж үзээрэй.') },
          { icon: Stethoscope, to: '/b1care/demo-doctor', title: tx('Doctor demo', 'Эмчийн demo'), text: tx('Open a doctor’s live queue and write a visit record.', 'Эмчийн шууд дараалал руу орж үзлэгийн бүртгэл бичнэ.') },
        ],
        foot: tx('All data is fictional. Not a medical device and no compliance claim.', 'Бүх өгөгдөл зохиомол. Эмнэлгийн төхөөрөмж биш, стандарт хангасан гэж мэдэгдэхгүй.'),
      }}
    />
  )
}
