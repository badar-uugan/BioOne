import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { activeProducts } from '../../app/products'
import { useLanguage } from '../../app/language'

export function Register() {
  const { t } = useLanguage()
  const [params] = useSearchParams()
  const [selected, setSelected] = useState(() => activeProducts.filter(p => p.path.slice(1) === params.get('service')).map(p => p.path))
  const [review, setReview] = useState(false)
  return <section className="registration container">
    <div className="registration-card">
      <h1>{t('Register')}</h1>
      <p>{t('Choose B1Pay, B1ID or both for your BioOne account.')}</p>
      <form onSubmit={event => { event.preventDefault(); if (selected.length) setReview(true) }}>
        <fieldset>
          <legend>{t('Select services')}</legend>
          {activeProducts.map(({ name, path, summary, icon: Icon }) =>
            <label className="service-choice" key={path}>
              <Icon aria-hidden="true" /><span><strong>{name}</strong>
              <small>{t(summary)}</small></span>
              <input type="checkbox" checked={selected.includes(path)} onChange={event => {
                setReview(false)
                setSelected(event.target.checked ? [...selected, path] : selected.filter(p => p !== path))
              }} />
            </label>)}
        </fieldset>
        <button className="btn btn-primary" disabled={!selected.length || review}>{t('View registration steps')}</button>
      </form>
      <div aria-live="polite">{review && <section className="registration-review">
        <h2>{t('Registration steps')}</h2>
        <ol><li>{t('Create your credentials and verify your contact email.')}</li>
          <li>{t('Review consent for each selected service and enroll your palmprint and face.')}</li>
          {selected.includes('/b1pay') && <li>{t('Set up your B1Pay demo wallet.')}</li>}
          {selected.includes('/b1id') && <li>{t('Set up your B1ID student profile for class attendance.')}</li>}
        </ol>
      </section>}</div>
      <p className="registration-notice">{t('Account creation will open when contact and biometric verification are available.')}</p>
    </div>
  </section>
}
