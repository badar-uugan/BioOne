import { useRef, useState } from 'react'
import { ArrowLeft, Check, KeyRound, Loader2, MapPin, ScanFace, ShieldCheck, Ticket } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { FaceCapture } from '../../account/FaceCapture'
import { leftOf, refreshPassState, usePassState, type Pass } from '../data/store'
import { payForPass, usePassWallet } from '../data/wallet'
import { levelLabel, money, useCatalog, useWhen } from '../format'
import { useB1passLanguage } from '../i18n'
import { Cover, Empty, GlassCard, PageSkeleton } from '../ui'
import { eventCategory, eventOrg } from '../labels'

type Phase = 'pick' | 'confirm' | 'face' | 'processing' | 'done'

const FAILURE: Record<string, [string, string]> = {
  face_mismatch: ['Your face did not match your B1Pay account. Try again.', 'Нүүр таны B1Pay бүртгэлтэй таараагүй. Дахин оролдоно уу.'],
  not_enrolled: ['No face is registered for payments. Register it in B1Pay first.', 'Төлбөрт зориулсан нүүр бүртгэгдээгүй байна. Эхлээд B1Pay-д бүртгүүлнэ үү.'],
  insufficient_balance: ['Not enough balance in your B1Pay wallet.', 'B1Pay хэтэвчийн үлдэгдэл хүрэлцэхгүй байна.'],
  biometric_payment_disabled: ['Biometric payment is paused in your B1Pay settings.', 'B1Pay тохиргоонд биометрийн төлбөр түр зогссон байна.'],
  pin_locked: ['Too many wrong PINs. Try again in a few minutes.', 'PIN буруу оруулсан тул түр түгжигдсэн. Хэдэн минутын дараа оролдоно уу.'],
  too_many_pin_attempts: ['Too many wrong PINs. The payment was cancelled.', 'PIN олон удаа буруу. Төлбөр цуцлагдлаа.'],
  pin_incorrect: ['Wrong PIN. Try again.', 'PIN буруу байна. Дахин оролдоно уу.'],
  pin_required: ['Enter your 4-digit PIN to pay this amount.', 'Энэ дүнд 4 оронтой PIN шаардлагатай.'],
  pin_not_set: ['Set a payment PIN in B1Pay settings first.', 'Эхлээд B1Pay тохиргоонд төлбөрийн PIN үүсгэнэ үү.'],
  poor_quality: ['The image was too dark or blurry. Try again with better light.', 'Зураг харанхуй эсвэл бүдэг байна. Гэрэлтэй газар дахин оролдоно уу.'],
  no_face: ['No face was found. Look straight at the camera.', 'Нүүр олдсонгүй. Камер луу шууд харна уу.'],
  multiple_faces: ['Only one person at a time, please.', 'Нэг дор нэг хүн л харагдах ёстой.'],
  spoof_suspected: ['This looks like a photo or a screen. Show your real face to the camera.', 'Зураг эсвэл дэлгэц шиг харагдаж байна. Камерт өөрийн нүүрээ шууд харуулна уу.'],
  network: ['Cannot reach the BioOne backend.', 'BioOne backend-тэй холбогдож чадсангүй.'],
  soldout: ['This pass type is sold out.', 'Энэ төрлийн пасс дууссан.'],
  unknown: ['This pass is no longer available.', 'Энэ пасс байхгүй болсон.'],
}

export function EventDetail() {
  const { tx } = useB1passLanguage()
  const when = useWhen()
  const cat = useCatalog()
  const { id } = useParams()
  const state = usePassState()
  const wallet = usePassWallet(true)
  const event = state.events.find(item => item.id === id)
  const [typeId, setTypeId] = useState<string | null>(null)
  const [phase, setPhase] = useState<Phase>('pick')
  const [pin, setPin] = useState('')
  const [pinAsked, setPinAsked] = useState(false) // the server asked for a PIN (the threshold, or recent small payments adding up)
  const [notice, setNotice] = useState<string | null>(null)
  const [done, setDone] = useState<{ pass: Pass; duplicate: boolean; balance: number } | null>(null)
  const sample = useRef<string | null>(null)
  // One key per purchase: a repeated tap or a retry after a dropped connection returns the first result instead of charging twice.
  const requestId = useRef(crypto.randomUUID())
  if (!state.ready) return <PageSkeleton cards={2} />
  if (!event) return <Empty title={tx('Event not found', 'Арга хэмжээ олдсонгүй')} action={<Link className="bp-btn" to="/b1pass/marketplace">{tx('Marketplace', 'Зах зээл')}</Link>} />
  const type = event.types.find(item => item.id === typeId) ?? null
  const ready = wallet.status === 'ready' ? wallet : null
  const needsPin = !!type && !!ready && (pinAsked || type.price >= ready.pinThreshold)
  const blocked = wallet.status === 'signed_out' ? tx('Sign in with your BioOne account to pay from your B1Pay wallet.', 'B1Pay хэтэвчээс төлөхийн тулд BioOne бүртгэлээрээ нэвтэрнэ үү.')
    : wallet.status === 'not_member' ? tx('Activate B1Pay to pay from your wallet.', 'Хэтэвчээс төлөхийн тулд B1Pay-г идэвхжүүлнэ үү.')
    : wallet.status === 'error' ? tx('Cannot read your B1Pay wallet right now.', 'B1Pay хэтэвчийг одоогоор уншиж чадсангүй.')
    : ready && !ready.faceEnrolled ? tx('Register your face in B1Pay to pay with it.', 'Нүүрээр төлөхийн тулд B1Pay-д нүүрээ бүртгүүлнэ үү.')
    : ready && !ready.biometricOn ? tx('Biometric payment is paused in your B1Pay settings.', 'B1Pay тохиргоонд биометрийн төлбөр түр зогссон байна.')
    : null
  const submit = async (frame: string, pinValue: string) => {
    if (!type) return
    setPhase('processing')
    const outcome = await payForPass({ eventId: event.id, typeId: type.id, sample: frame, pin: pinValue || undefined, key: requestId.current })
    wallet.reload()
    if (!outcome.ok) {
      if (outcome.reason === 'pin_required') setPinAsked(true)
      if (outcome.reason === 'pin_incorrect' || outcome.reason === 'pin_required') setPin('')
      const text = FAILURE[outcome.reason]
      setNotice(text ? tx(...text) : tx(`Payment was not completed (${outcome.reason}).`, `Төлбөр дуусаагүй (${outcome.reason}).`))
      sample.current = null
      return setPhase('confirm')
    }
    void refreshPassState()
    requestId.current = crypto.randomUUID()
    setDone({ pass: outcome.pass, duplicate: outcome.duplicate, balance: outcome.balanceAfter })
    setPhase('done')
  }
  const membership = event.kind === 'membership'
  return (
    <div className="pw-stack">
      <Link to="/b1pass/marketplace" className="pw-back"><ArrowLeft size={16} aria-hidden="true" />{tx('Marketplace', 'Зах зээл')}</Link>
      <GlassCard className="bp-detail">
        <Cover category={event.category} image={event.image} className="is-large" />
        <div className="bp-detail-copy">
          <small>{eventCategory(event, tx)} · {eventOrg(event)}</small>
          <h1>{cat(event.title)}</h1>
          <p>{cat(event.blurb)}</p>
          <dl className="bp-facts">
            <div><dt>{membership ? tx('Open', 'Нээлттэй') : tx('When', 'Хэзээ')}</dt><dd>{membership ? tx('Daily, with your palm or face', 'Өдөр бүр, алга эсвэл нүүрээр') : when.span(event.startsAt, event.endsAt)}</dd></div>
            <div><dt>{tx('Where', 'Хаана')}</dt><dd><MapPin size={13} aria-hidden="true" /> {event.venue}</dd></div>
          </dl>
        </div>
      </GlassCard>

      <GlassCard className="pw-card" aria-labelledby="types-title">
        <div className="pw-card-head"><h2 id="types-title">{membership ? tx('Choose a membership', 'Гишүүнчлэл сонгох') : tx('Choose a ticket', 'Тасалбар сонгох')}</h2></div>
        <ul className="bp-types" role="radiogroup" aria-labelledby="types-title">
          {event.types.map(item => {
            const left = leftOf(state, item)
            return (
              <li key={item.id}>
                <button type="button" role="radio" aria-checked={typeId === item.id} disabled={left <= 0 || phase !== 'pick'} className="bp-type"
                  onClick={() => { setTypeId(item.id); setNotice(null) }}>
                  <span className="bp-type-main"><strong>{item.name}</strong><small>{tx(...levelLabel[item.level])}{item.days ? ` · ${item.days} ${tx('days', 'хоног')}` : ''}</small></span>
                  <span className="bp-type-price"><strong>{money(item.price)}</strong><small>{left > 0 ? `${left} ${tx('left', 'үлдсэн')}` : tx('Sold out', 'Дууссан')}</small></span>
                  {typeId === item.id && <Check size={18} aria-hidden="true" />}
                </button>
              </li>
            )
          })}
        </ul>
        {phase === 'pick' && (
          <button type="button" className="bp-btn" disabled={!type} onClick={() => setPhase('confirm')}>
            <Ticket size={16} aria-hidden="true" />{tx('Pay with B1Pay', 'B1Pay-ээр төлөх')}{type ? ` · ${money(type.price)}` : ''}
          </button>
        )}
      </GlassCard>

      {type && phase !== 'pick' && (
        <GlassCard className="pw-card bp-pay" aria-labelledby="pay-title" aria-live="polite">
          <div className="pw-card-head"><h2 id="pay-title"><ShieldCheck size={18} aria-hidden="true" />{tx('B1Pay payment', 'B1Pay төлбөр')}</h2><span className="bp-demo">{tx('Demo money', 'Demo мөнгө')}</span></div>
          <dl className="bp-facts">
            <div><dt>{tx('Item', 'Бараа')}</dt><dd>{cat(event.title)} · {cat(type.name)}</dd></div>
            <div><dt>{tx('Amount', 'Дүн')}</dt><dd>{money(type.price)}</dd></div>
            {phase === 'done' && done
              ? <div><dt>{tx('B1Pay balance', 'B1Pay үлдэгдэл')}</dt><dd>{money(done.balance)}</dd></div>
              : ready && <><div><dt>{tx('B1Pay balance', 'B1Pay үлдэгдэл')}</dt><dd>{money(ready.balance)}</dd></div>
                  <div><dt>{tx('Balance after', 'Төлсний дараах үлдэгдэл')}</dt><dd>{money(ready.balance - type.price)}</dd></div></>}
          </dl>
          {phase === 'confirm' && (
            <>
              {needsPin && (
                <label className="bp-pin"><span><KeyRound size={15} aria-hidden="true" />{tx('Your B1Pay PIN', 'Таны B1Pay PIN')}</span>
                  <input inputMode="numeric" maxLength={4} autoComplete="off" value={pin} placeholder="••••" onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))} /></label>
              )}
              <p className="pw-fine">{tx('You pay from your B1Pay wallet. The camera checks that your face is the account owner’s (1:1), and a PIN is asked for larger amounts. Nothing is charged unless both pass.', 'B1Pay хэтэвчээсээ төлнө. Камер нүүр таны бүртгэлийнх эсэхийг (1:1) шалгана, их дүнд PIN асууна. Хоёулаа таарвал л мөнгө хасагдана.')}</p>
              {(blocked || notice) && <p className="pw-error" role="alert">{blocked ?? notice}</p>}
              <div className="bp-actions">
                <button type="button" className="bp-btn" disabled={!ready || !!blocked || (needsPin && pin.length !== 4) || ready.balance < type.price}
                  onClick={() => { setNotice(null); setPhase('face') }}><ScanFace size={16} aria-hidden="true" />{tx('Verify face and pay', 'Нүүрээр баталгаажуулж төлөх')}</button>
                <button type="button" className="bp-btn is-ghost" onClick={() => { setPhase('pick'); setNotice(null); setPin(''); setPinAsked(false) }}>{tx('Cancel', 'Болих')}</button>
              </div>
              {ready && ready.balance < type.price && !blocked && <p className="pw-error" role="alert">{tx(...FAILURE.insufficient_balance)} <Link to="/b1pay/top-up">{tx('Top up', 'Цэнэглэх')}</Link></p>}
            </>
          )}
          {phase === 'face' && (
            <div className="bp-face">
              <FaceCapture needed={1} onDone={samples => { sample.current = samples[0]; void submit(samples[0], pin) }}
                onCancel={() => { setNotice(null); setPhase('confirm') }} />
            </div>
          )}
          {phase === 'processing' && <p className="bp-working"><Loader2 size={18} className="bp-spin" aria-hidden="true" />{tx('Verifying your face and paying…', 'Нүүрийг шалгаж, төлбөр хийж байна…')}</p>}
          {phase === 'done' && done && <Done pass={done.pass} duplicate={done.duplicate} />}
        </GlassCard>
      )}
    </div>
  )
}

function Done({ pass, duplicate }: { pass: Pass; duplicate: boolean }) {
  const { tx } = useB1passLanguage()
  return (
    <>
      <p className="pw-note is-ok"><Check size={16} aria-hidden="true" />{duplicate ? tx('Already paid: no second charge.', 'Аль хэдийн төлөгдсөн: давхар хасаагүй.') : tx('Payment successful. Your pass is ready.', 'Төлбөр амжилттай. Пасс бэлэн боллоо.')}</p>
      <p className="pw-fine">{tx('Reference', 'Лавлах')}: {pass.ref}</p>
      <div className="bp-actions">
        <Link className="bp-btn" to={`/b1pass/passes/${pass.id}`}>{tx('Open my pass', 'Пасс нээх')}</Link>
        <Link className="bp-btn is-ghost" to="/b1pass/passes">{tx('My passes', 'Миний пасс')}</Link>
      </div>
    </>
  )
}
