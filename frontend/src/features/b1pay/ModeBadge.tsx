import { useB1payLanguage } from './i18n'

export function ModeBadge({ mode }: { mode: 'api' | 'demo' | undefined }) {
  const { t } = useB1payLanguage()
  return (
    <span className={`b1pay-mode is-${mode ?? 'pending'}`}>
      {t(mode === 'api' ? 'Live API' : mode === 'demo' ? 'Backend offline' : 'Connecting…')}
    </span>
  )
}
