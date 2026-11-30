import { useLanguage } from '../app/language'
import { Link } from 'react-router-dom'

export function BrandContent({ wordmarkOnly = false }: { wordmarkOnly?: boolean }) {
  return (
    <>
      {!wordmarkOnly && <span className="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 32 32" fill="none">
          <circle cx="16" cy="16" r="12.25" stroke="currentColor" strokeWidth="1.25" />
          <circle cx="16" cy="16" r="6.75" stroke="currentColor" strokeWidth="1" opacity=".55" />
          <path d="M16 3.75v7M16 21.25v7M3.75 16h7M21.25 16h7" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
          <circle cx="16" cy="16" r="2.4" fill="currentColor" />
        </svg>
      </span>}
      <span className="brand-word">BioOne</span>
    </>
  )
}

export function Logo({ to = '/', wordmarkOnly = false }: { to?: string; wordmarkOnly?: boolean }) {
  const { t } = useLanguage()
  return (
    <Link className="brand" to={to} aria-label={t("BioOne home")}>
      <BrandContent wordmarkOnly={wordmarkOnly} />
    </Link>
  )
}
