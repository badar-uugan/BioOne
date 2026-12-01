import { useState } from 'react'
import { ArrowRight, Check, Receipt, Wallet } from 'lucide-react'
import { useLanguage } from '../../app/language'

const startingBalance = 50000
const money = (value: number) => `${value.toLocaleString('en-US')} ₮`

export function Overview() {
  const { t } = useLanguage()
  const [balance, setBalance] = useState(startingBalance)
  const [amount, setAmount] = useState('8500')
  const [step, setStep] = useState<'amount' | 'review' | 'receipt'>('amount')
  const [error, setError] = useState('')
  const value = Number(amount)

  function reset() {
    setStep('amount')
    setError('')
    setBalance(startingBalance)
    setAmount('8500')
  }

  return (
    <section className="service-panel pay-panel" aria-labelledby="terminal-title">
      <div className="panel-bar"><span><Wallet size={18} /> B1Pay POS</span><span>{t('Demo wallet')}</span></div>
      <div className="panel-body">
        <div className="wallet-strip"><span>{t('Wallet balance')}</span><strong>{money(balance)}</strong></div>
        <div className="panel-title"><h2 id="terminal-title">{t('Campus café')}</h2><Receipt size={24} /></div>
        <form onSubmit={event => {
          event.preventDefault()
          if (step === 'receipt') return
          if (!/^\d+$/.test(amount) || !Number.isSafeInteger(value) || value < 1) {
            setError('Enter a positive whole amount.')
            return
          }
          if (value > balance) {
            setError('Insufficient demo balance.')
            return
          }
          setError('')
          if (step === 'amount') setStep('review')
          else {
            setBalance(balance - value)
            setStep('receipt')
          }
        }}>
          {step === 'amount' ? (
            <label className="amount-label">{t('Payment amount')}
              <span className="amount-field"><input inputMode="numeric" value={amount} onChange={event => {
                setAmount(event.target.value)
                setError('')
              }} aria-invalid={Boolean(error)} aria-describedby={error ? 'amount-error' : undefined} /><span>₮</span></span>
            </label>
          ) : (
            <div className="receipt-total" role="status">
              <span>{step === 'review' ? t('Amount to confirm') : <><Check size={17} />{t('Demo payment complete')}</>}</span>
              <strong>{money(value)}</strong>
            </div>
          )}
          {error && <p className="amount-error" id="amount-error" role="alert">{t(error)}</p>}
          {step !== 'receipt' && <button className="panel-action" type="submit">{t(step === 'amount' ? 'Review payment' : 'Confirm demo payment')} <ArrowRight size={16} /></button>}
          {step === 'review' && <button type="button" className="panel-link" onClick={() => setStep('amount')}>{t('Edit amount')}</button>}
        </form>
        {step === 'receipt' && <button className="panel-action" onClick={reset}>{t('Restart demo')} <ArrowRight size={16} /></button>}
      </div>
      <p className="panel-foot">{t('Try a payment with fictional money. The camera stays off.')}</p>
    </section>
  )
}
