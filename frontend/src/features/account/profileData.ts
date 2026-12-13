import { fetchQuery, peekQuery, setQueryData, useQuery } from '../../shared/query'

export type Profile = {
  full_name: string; email: string | null; phone: string | null; avatar: string | null; username: string
  student: { university: string; student_id: string; program: string } | null
  services: string[]; palm_enrolled: boolean; face_enrolled: boolean
  biometric_next_change: { palm: string | null; face: string | null }
  biometric_updated_at?: { palm: string | null; face: string | null }
}

export const PROFILE_KEY = 'auth/profile'
export class HttpError extends Error {
  status: number
  constructor(status: number) { super('http_' + status); this.status = status }
}

async function getProfile(): Promise<Profile> {
  const response = await fetch('/api/auth/profile', { credentials: 'same-origin' })
  if (!response.ok) throw new HttpError(response.status)
  return response.json()
}

/** The signed-in account's profile, shared by /profile and /profile/biometrics (one request, shown at once on the second page). */
export const useProfile = (enabled = true) => useQuery<Profile>(enabled ? PROFILE_KEY : null, getProfile, { staleMs: 30_000 })
export const loadProfile = () => fetchQuery(PROFILE_KEY, getProfile)
export const cachedProfile = () => peekQuery<Profile>(PROFILE_KEY)
export const storeProfile = (profile: Profile) => setQueryData(PROFILE_KEY, profile)
