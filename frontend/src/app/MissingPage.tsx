import { useLanguage } from './language'
import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'

export function MissingPage() {
  const { t } = useLanguage()
  return (
    <section className="missing">
      <div className="container">
        <p className="eyebrow" style={{ justifyContent: 'center' }}>
          {t("404 / Signal lost")}
        </p>
        <h1>404</h1>
        <p>{t("This route does not exist. The platform is still here.")}</p>
        <Link className="btn btn-primary" to="/">
          <ArrowLeft size={15} aria-hidden="true" /> {t("Return to BioOne")}
        </Link>
      </div>
    </section>
  )
}
