import { useState } from 'react'
import { Search } from 'lucide-react'
import { useTransactions, type TxFilter } from '../data/wallet'
import { useB1payLanguage } from '../i18n'
import { Empty, TxRow, GlassCard } from './ui'

const TYPES: { value: TxFilter['type']; label: string }[] = [{ value: '', label: 'All' }, { value: 'income', label: 'Income' }, { value: 'expense', label: 'Expense' }]

export function Transactions() {
  const { t } = useB1payLanguage()
  const [filter, setFilter] = useState<TxFilter>({ type: '', q: '', from: '', to: '' })
  const { rows, more, error, loadMore } = useTransactions(filter)
  const set = (patch: Partial<TxFilter>) => setFilter(f => ({ ...f, ...patch }))
  return (
    <div className="pw-stack">
      <header className="pw-head"><h1>{t('Transactions')}</h1></header>
      <div className="pw-filters">
        <div className="pw-seg" role="radiogroup" aria-label={t('Type')}>
          {TYPES.map(o => <button key={o.value} type="button" role="radio" aria-checked={filter.type === o.value} onClick={() => set({ type: o.value })}>{t(o.label)}</button>)}
        </div>
        <label className="pw-search"><Search size={17} aria-hidden="true" /><span className="sr-only">{t('Search by merchant')}</span>
          <input type="search" value={filter.q} placeholder={t('Search by merchant')} onChange={e => set({ q: e.target.value })} /></label>
        <label className="pw-date">{t('From')}<input type="date" value={filter.from} max={filter.to || undefined} onChange={e => set({ from: e.target.value })} /></label>
        <label className="pw-date">{t('To')}<input type="date" value={filter.to} min={filter.from || undefined} onChange={e => set({ to: e.target.value })} /></label>
      </div>
      <GlassCard className="pw-card" aria-live="polite">
        {error ? <p className="pw-error" role="alert">{t('The history could not be loaded. Is the B1Pay API running?')}</p>
          : rows === null ? <ul className="pw-list">{[0, 1, 2, 3, 4].map(i => <li key={i}><i className="pw-skel pw-skel-row" /></li>)}</ul>
            : rows.length === 0 ? <Empty>{t('No transactions match these filters.')}</Empty>
              : <ul className="pw-list">{rows.map(tx => <TxRow key={tx.id} tx={tx} />)}</ul>}
        {more && <button type="button" className="pw-btn is-ghost pw-more" onClick={() => void loadMore()}>{t('Show more')}</button>}
      </GlassCard>
    </div>
  )
}
