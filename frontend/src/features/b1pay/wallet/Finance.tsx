import { Coffee, Package, ShoppingBag, Utensils, Wrench, type LucideIcon } from 'lucide-react'
import { useFinance } from '../data/wallet'
import type { FinanceGroup } from '../data/types'
import { useB1payLanguage } from '../i18n'
import { plainMoney } from './format'
import { mnWeekday } from '../../../shared/mnDate'
import { Empty, GlassCard } from './ui'

const GROUPS: Record<FinanceGroup, { label: string; icon: LucideIcon }> = {
  food: { label: 'Food and groceries', icon: Utensils }, retail: { label: 'Retail', icon: ShoppingBag },
  coffee: { label: 'Coffee shop', icon: Coffee }, service: { label: 'Services', icon: Wrench }, other: { label: 'Other', icon: Package },
}

/** Every number here is computed by the server from the customer's own ledger. */
export function Finance() {
  const { t, language } = useB1payLanguage()
  const { view, error } = useFinance()
  const peak = Math.max(1, ...(view?.daily.map(d => d.spent) ?? [0]))
  const total = view?.categories.reduce((s, c) => s + c.spent, 0) ?? 0
  const weekday = (iso: string) => language === 'mn' ? mnWeekday(new Date(iso + 'T12:00:00').getTime()) : new Date(iso + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'narrow' })
  return (
    <div className="pw-stack">
      <header className="pw-head"><h1>{t('My finance')}</h1></header>
      {error && <p className="pw-error" role="alert">{t('The statistics could not be loaded. Is the B1Pay API running?')}</p>}
      <div className="pw-three">
        {([['Today', view?.spent_today], ['This week', view?.spent_week], ['This month', view?.spent_month]] as const).map(([label, value]) => (
          <GlassCard key={label} className="pw-mini"><span>{t(label)}</span><strong>{value == null ? <i className="pw-skel pw-skel-line" /> : plainMoney(value)}</strong></GlassCard>
        ))}
      </div>
      <div className="pw-two">
        <GlassCard className="pw-mini"><span>{t('Total income')}</span><strong className="is-in">{view ? `+${plainMoney(view.income_total)}` : <i className="pw-skel pw-skel-line" />}</strong></GlassCard>
        <GlassCard className="pw-mini"><span>{t('Total spending')}</span><strong>{view ? `−${plainMoney(view.expense_total)}` : <i className="pw-skel pw-skel-line" />}</strong></GlassCard>
      </div>

      <GlassCard className="pw-card" aria-labelledby="daily-title">
        <h2 id="daily-title">{t('Spending, last 14 days')}</h2>
        {!view ? <i className="pw-skel pw-skel-chart" /> : (
          <div className="pw-bars" role="img" aria-label={t('Daily spending chart')}>
            {view.daily.map((d, i) => (
              <div key={d.day} className={i === view.daily.length - 1 ? 'is-today' : undefined} title={`${d.day}: ${plainMoney(d.spent)}`}>
                <i style={{ height: `${Math.max(d.spent ? 6 : 2, (d.spent / peak) * 100)}%` }} /><span>{weekday(d.day)}</span>
              </div>
            ))}
          </div>
        )}
      </GlassCard>

      <GlassCard className="pw-card" aria-labelledby="cat-title">
        <h2 id="cat-title">{t('This month by category')}</h2>
        {view && view.categories.length === 0 && <Empty>{t('No spending this month yet.')}</Empty>}
        {!view && <i className="pw-skel pw-skel-chart" />}
        {view && view.categories.length > 0 && (
          <ul className="pw-cats">
            {view.categories.map(c => {
              const { label, icon: Icon } = GROUPS[c.group]
              const share = total ? Math.round((c.spent / total) * 100) : 0
              return (
                <li key={c.group}>
                  <GlassCard className="pw-txicon"><Icon size={17} aria-hidden="true" /></GlassCard>
                  <span className="pw-cat-main"><span><strong>{t(label)}</strong><em>{plainMoney(c.spent)}</em></span><i role="presentation"><b style={{ width: `${share}%` }} /></i></span>
                  <small>{share}%</small>
                </li>
              )
            })}
          </ul>
        )}
      </GlassCard>
    </div>
  )
}
