import { Check } from 'lucide-react'
import { MerchantGlyph } from '../data/MerchantGlyph'
import type { Merchant, PosConfig } from '../data/types'
import { useB1payLanguage } from '../i18n'
import { merchantSubtitle } from './labels'

/** Demo merchants from the server. Every merchant, including "Other", is chosen with one tap: no typing. */
export function MerchantPicker({ config, current, onSelect }: {
  config: PosConfig
  current: string | null
  onSelect: (merchant: Merchant) => void
}) {
  const { t } = useB1payLanguage()
  return (
    <div className="pt-picker">
      <div>
        <h2 id="pos-title">{t('Choose a merchant')}</h2>
        <p className="pt-muted">{t('Choose the business that is taking the payment.')}</p>
      </div>
      <div className="pt-merchants" role="radiogroup" aria-label={t('Choose a merchant')}>
        {config.merchants.map(m => {
          const on = m.id === current
          return (
            <button key={m.id} type="button" role="radio" aria-checked={on} className={on ? 'is-on' : undefined} onClick={() => onSelect(m)}>
              <MerchantGlyph slug={m.slug} category={m.category} size={22} />
              {on && <Check className="pt-merchant-check" size={16} aria-hidden="true" />}
              <strong>{t(m.name)}</strong>
              <small>{t(merchantSubtitle(m))}</small>
            </button>
          )
        })}
      </div>
      <p className="pt-fine">{t('Demo merchants only. They are fictional and not connected to any real business.')}</p>
    </div>
  )
}
