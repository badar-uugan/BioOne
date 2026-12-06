import { useState } from 'react'
import { Check } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useB1payLanguage } from '../i18n'
import { useWalletContext } from './context'
import { plainMoney } from './format'
import { GlassCard } from './ui'

const QUICK = [10_000, 50_000, 100_000, 200_000]
const MAX = 500_000

export function TopUp() {
  const { t } = useB1payLanguage()
  const { wallet } = useWalletContext()
  const [amount, setAmount] = useState('')
  const [state, setState] = useState<'idle' | 'busy' | 'ok' | 'bad'>('idle')
  const value = Number(amount)
  const valid = /^\d+$/.test(amount) && value >= 1 && value <= MAX
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!valid) return
    setState('busy')
    try { await wallet.topUp(value); setState('ok'); setAmount('') } catch { setState('bad') }
  }
  return (
    <div className="pw-stack pw-narrow">
      <header className="pw-head"><h1>{t('Top up wallet')}</h1><p>{t('Add demo money to your wallet. No card or bank is connected.')}</p></header>
      <GlassCard className="pw-card"><form className="pw-form" onSubmit={e => void submit(e)}>
        <p className="pw-label">{t('Current balance')}</p>
        <strong className="pw-bigmoney">{wallet.view ? plainMoney(wallet.view.balance) : '—'}</strong>
        <label className="pw-field">{t('Amount')}
          <span className="pw-amountfield"><input inputMode="numeric" autoComplete="off" value={amount} placeholder="0"
            onChange={e => { setAmount(e.target.value.replace(/\D/g, '').slice(0, 7)); setState('idle') }} /><span>₮</span></span>
        </label>
        <div className="pw-chips">{QUICK.map(v => <button key={v} type="button" aria-pressed={value === v} onClick={() => { setAmount(String(v)); setState('idle') }}>{plainMoney(v)}</button>)}</div>
        <p className="pw-fine">{t('Up to {max} per top-up. Demo money only.').replace('{max}', plainMoney(MAX))}</p>
        {state === 'ok' && <p className="pw-note is-ok" role="status"><Check size={16} aria-hidden="true" />{t('Top-up added to your wallet.')}</p>}
        {state === 'bad' && <p className="pw-error" role="alert">{t('The top-up failed. Try again.')}</p>}
        <button className="pw-btn" disabled={!valid || state === 'busy'}>{state === 'busy' ? t('Adding…') : t('Top up')}</button>
        <Link className="pw-link" to="/b1pay/dashboard">{t('Back to home')}</Link>
      </form></GlassCard>
    </div>
  )
}
