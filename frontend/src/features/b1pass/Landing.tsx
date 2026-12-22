import { Hand, KeyRound, ScanFace, ShieldCheck, TicketCheck, Zap } from 'lucide-react'
import { MinimalLanding } from '../../shared/MinimalLanding'
import { usePerson } from './data/person'
import { useB1passLanguage } from './i18n'

/** /b1pass: the product page, the same layout as B1Pay and B1Attend. Everything here is a fictional demo. */
export function Landing() {
  const { tx } = useB1passLanguage()
  const person = usePerson()
  const open = person ? '/b1pass/dashboard' : '/login?next=/b1pass/dashboard'
  return (
    <MinimalLanding
      tone="pass"
      name="B1Pass"
      icon={TicketCheck}
      back={tx('All solutions', 'Бүх шийдлүүд')}
      tagline={tx('Your identity is your ticket.', 'Таны биометр — таны тасалбар.')}
      description={tx('Buy a ticket or a membership, keep it in your wallet and walk in with your palm or face. No QR code, no card.', 'Тасалбар, гишүүнчлэл худалдаж аваад хэтэвчиндээ хадгалж, алга эсвэл нүүрээрээ нэвтэрнэ. QR код, карт хэрэггүй.')}
      registerLabel={tx('Register', 'Бүртгүүлэх')}
      registerTo="/register"
      panel={{
        title: tx('Why B1Pass', 'Яагаад B1Pass гэж'),
        badge: tx('Demo', 'Демо'),
        benefits: [
          { icon: Zap, title: tx('Nothing to lose', 'Алдах зүйлгүй'), text: tx('Your palm cannot be forgotten at home or sold on.', 'Алгыг гэртээ мартах, дамжуулж зарах боломжгүй.') },
          { icon: Hand, title: tx('A shorter queue', 'Богино дараалал'), text: tx('Staff stop scanning codes and check only the exceptions.', 'Ажилтан код уншуулахаа больж, зөвхөн онцгой тохиолдлыг шалгана.') },
          { icon: ScanFace, title: tx('One ticket, one entry', 'Нэг тасалбар — нэг нэвтрэлт'), text: tx('A used ticket cannot be used again, even at another gate.', 'Ашигласан тасалбарыг өөр хаалгаар ч дахин ашиглах боломжгүй.') },
          { icon: ShieldCheck, title: tx('Recognition never opens a door alone', 'Танилт дангаараа хаалга нээхгүй'), text: tx('The pass is checked too. Entry logs keep no photo and no biometric data.', 'Пассыг мөн шалгана. Бүртгэлд зураг, биометрийн мэдээлэл хадгалагдахгүй.') },
        ],
        primary: { to: open, label: person ? tx('Open my dashboard', 'Миний dashboard') : tx('Sign in to buy', 'Нэвтэрч авах') },
        secondary: person ? undefined : { to: '/register', label: tx('Create an account', 'Бүртгэл үүсгэх') },
        demos: [
          { icon: ScanFace, to: '/b1pass/demo-gate', title: tx('Try the demo gate', 'Demo хаалга турших'), text: tx('Pick an event, show a palm or a face and watch the gate decide.', 'Арга хэмжээ сонгож, алга эсвэл нүүрээ харуулаад хаалга хэрхэн шийддэгийг хараарай.') },
          { icon: KeyRound, to: '/b1pass/demo-organizer', title: tx('Organizer demo', 'Зохион байгуулагчийн demo'), text: tx('See who bought passes and who came in.', 'Хэн пасс авсан, хэн нэвтэрснийг харна.') },
        ],
        foot: tx('Fictional events and demo money. Recognition is real, the liveness check is basic.', 'Зохиомол арга хэмжээ, туршилтын мөнгө. Танилт жинхэнэ, liveness шалгалт энгийн.'),
      }}
    />
  )
}
