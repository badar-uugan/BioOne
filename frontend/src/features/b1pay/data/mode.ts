import { useEffect, useState } from 'react'

/** 'api' when the BioOne backend answers /api/health with a working database; payments need it (there is no offline demo). */
export function useBackendMode() {
  const [mode, setMode] = useState<'api' | 'demo' | undefined>()
  useEffect(() => {
    let alive = true
    fetch('/api/health', { signal: AbortSignal.timeout(2500) })
      .then(r => (r.ok ? r.json() : null))
      .then(body => { if (alive) setMode(body?.database === 'ok' ? 'api' : 'demo') })
      .catch(() => { if (alive) setMode('demo') })
    return () => { alive = false }
  }, [])
  return mode
}
