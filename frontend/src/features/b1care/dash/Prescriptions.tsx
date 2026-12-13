import { Pill } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useApi, type MedicalRecord } from '../data/api'
import { explain, useWhen } from '../format'
import { useCareLanguage } from '../i18n'
import { Empty, GlassCard, Working } from '../ui'

/** /b1care/prescriptions: every demo prescription written in your visits, grouped by visit. */
export function Prescriptions() {
  const { tx } = useCareLanguage()
  const when = useWhen()
  const list = useApi<{ records: MedicalRecord[] }>('/api/b1care/records')
  const withDrugs = list.state === 'ready' ? list.data.records.filter(r => r.prescriptions.length) : []
  return (
    <div className="bc-home">
      <div className="bc-hello"><div><p>{tx('Prescriptions', 'Эмийн жор')}</p><h1>{tx('Your prescriptions', 'Таны эмийн жор')}</h1></div></div>
      {list.state === 'loading' && <Working text={tx('Loading…', 'Ачаалж байна…')} />}
      {list.state === 'error' && <p className="pw-error" role="alert">{explain(list.error, tx)}</p>}
      {list.state === 'ready' && !withDrugs.length && <GlassCard className="pw-card"><Empty icon={Pill} title={tx('No prescriptions', 'Эмийн жор алга')} text={tx('Prescriptions a doctor writes during a visit appear here.', 'Эмч үзлэгийн үеэр бичсэн жор энд харагдана.')} /></GlassCard>}
      {withDrugs.map(r => (
        <GlassCard key={r.id} className="pw-card bc-block">
          <div className="pw-card-head"><h2>{when.date(r.visitAt)} · {r.doctor}</h2><Link className="bc-link" to={`/b1care/records/${r.id}`}>{tx('Record', 'Түүх')}</Link></div>
          <ul className="bc-list">{r.prescriptions.map(p => <li key={p.id} className="bc-row"><span className="bc-row-main"><strong>{p.medication}</strong><small>{[p.dosage, p.instructions].filter(Boolean).join(' · ') || '–'}</small></span></li>)}</ul>
        </GlassCard>
      ))}
      <p className="pw-fine">{tx('Demo prescriptions only. They are not real treatment advice.', 'Demo жор. Бодит эмчилгээний зөвлөгөө биш.')}</p>
    </div>
  )
}
