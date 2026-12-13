import { FileText } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { BackLink } from '../../../shared/BackLink'
import { useApi, type MedicalRecord } from '../data/api'
import { explain, useWhen } from '../format'
import { useCareLanguage } from '../i18n'
import { Empty, GlassCard, Working } from '../ui'

/** /b1care/records: the medical timeline, newest first. Only your own records are ever returned. */
export function Records() {
  const { tx } = useCareLanguage()
  const when = useWhen()
  const list = useApi<{ records: MedicalRecord[] }>('/api/b1care/records')
  return (
    <div className="bc-home">
      <div className="bc-hello"><div><p>{tx('Medical history', 'Үзлэгийн түүх')}</p><h1>{tx('Your records', 'Таны түүх')}</h1></div></div>
      {list.state === 'loading' && <Working text={tx('Loading…', 'Ачаалж байна…')} />}
      {list.state === 'error' && <p className="pw-error" role="alert">{explain(list.error, tx)}</p>}
      {list.state === 'ready' && !list.data.records.length && <GlassCard className="pw-card"><Empty icon={FileText} title={tx('No records yet', 'Үзлэгийн түүх алга')} text={tx('A record appears after a doctor finishes your visit.', 'Эмч үзлэгийг дуусгасны дараа энд харагдана.')} /></GlassCard>}
      {list.state === 'ready' && list.data.records.length > 0 && (
        <ol className="bc-timeline">
          {list.data.records.map(r => (
            <li key={r.id}>
              <Link to={`/b1care/records/${r.id}`}>
                <GlassCard className="pw-card bc-record" interactive>
                  <span className="bc-record-top"><strong>{r.diagnosis}</strong><small>{when.date(r.visitAt)}</small></span>
                  <small>{r.hospital} · {r.doctor} · {tx(r.specialtyEn, r.specialtyMn)}</small>
                  {r.complaint && <small>{tx('Complaint', 'Зовиур')}: {r.complaint}</small>}
                </GlassCard>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

export function RecordDetail() {
  const { tx } = useCareLanguage()
  const when = useWhen()
  const { id } = useParams()
  const one = useApi<{ record: MedicalRecord }>(id ? `/api/b1care/records/${id}` : null)
  if (one.state === 'loading') return <Working text={tx('Loading…', 'Ачаалж байна…')} />
  if (one.state !== 'ready') return <GlassCard className="pw-card"><Empty title={tx('Record not found', 'Түүх олдсонгүй')} action={<Link className="bc-btn is-small" to="/b1care/records">{tx('All records', 'Бүх түүх')}</Link>} /></GlassCard>
  const r = one.data.record
  return (
    <div className="bc-home bc-narrow">
      <BackLink fallback="/b1care/records">{tx('Records', 'Үзлэгийн түүх')}</BackLink>
      <GlassCard className="pw-card bc-ticket">
        <div className="bc-ticket-head"><div><small>{tx(r.typeEn, r.typeMn)}</small><h1>{r.diagnosis}</h1></div></div>
        <dl className="bc-facts is-wide">
          <div><dt>{tx('Hospital', 'Эмнэлэг')}</dt><dd>{r.hospital}</dd></div>
          <div><dt>{tx('Doctor', 'Эмч')}</dt><dd>{r.doctor}</dd></div>
          <div><dt>{tx('Specialty', 'Мэргэжил')}</dt><dd>{tx(r.specialtyEn, r.specialtyMn)}</dd></div>
          <div><dt>{tx('Visit date', 'Үзлэгийн огноо')}</dt><dd>{when.both(r.visitAt)}</dd></div>
          <div><dt>{tx('Patient complaint', 'Зовиур')}</dt><dd>{r.complaint || '–'}</dd></div>
          <div><dt>{tx('Diagnosis', 'Онош')}</dt><dd>{r.diagnosis}</dd></div>
        </dl>
        <section className="bc-sub"><h2>{tx('Doctor notes', 'Эмчийн тэмдэглэл')}</h2><p>{r.notes || '–'}</p></section>
        <section className="bc-sub"><h2>{tx('Prescription', 'Эмийн жор')}</h2>
          {r.prescriptions.length ? <ul className="bc-list">{r.prescriptions.map(p => <li key={p.id} className="bc-row"><span className="bc-row-main"><strong>{p.medication}</strong><small>{[p.dosage, p.instructions].filter(Boolean).join(' · ') || '–'}</small></span></li>)}</ul> : <p>{tx('No prescription.', 'Жор бичээгүй.')}</p>}
        </section>
        <section className="bc-sub"><h2>{tx('Follow-up recommendation', 'Дахин үзүүлэх санал')}</h2><p>{r.followup || '–'}</p></section>
        <p className="pw-fine">{tx('Fictional demo record written by a demo doctor. Not medical advice.', 'Demo эмчийн бичсэн зохиомол түүх. Эмнэлгийн зөвлөгөө биш.')}</p>
      </GlassCard>
    </div>
  )
}
