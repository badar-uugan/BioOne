import { useEffect, useState } from 'react'
import { API_URL, apiClient, apiReachable } from './api'
import { demoClient } from './demo'
import type { PayClient } from './types'

// Pick the backend once per page load: the FastAPI API when VITE_B1PAY_API is set and
// answers /health, otherwise the in-browser demo. Vercel builds without the variable
// go straight to demo mode and never try to reach localhost.
let choice: Promise<PayClient> | null = null
const pick = () => (choice ??= apiReachable().then(ok => (ok ? apiClient : demoClient)))

export function usePayClient(): PayClient | null {
  const [client, setClient] = useState<PayClient | null>(API_URL ? null : demoClient)
  useEffect(() => {
    if (!API_URL) return
    let alive = true
    void pick().then(c => { if (alive) setClient(c) })
    return () => { alive = false }
  }, [])
  return client
}
