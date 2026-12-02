import { useEffect, useState } from 'react'
import { backendMode } from '../../../shared/backend'
import { apiClient } from './api'
import { demoClient } from './demo'
import type { PayClient } from './types'

/** The FastAPI client when the backend answers, otherwise the in-browser demo. */
export function usePayClient(): PayClient | null {
  const [client, setClient] = useState<PayClient | null>(null)
  useEffect(() => {
    let alive = true
    void backendMode().then(mode => { if (alive) setClient(mode === 'api' ? apiClient : demoClient) })
    return () => { alive = false }
  }, [])
  return client
}
