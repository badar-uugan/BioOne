// Service-specific registration fields that the backend does not store yet
// (core.users has no B1Attend student columns). DEMO ONLY: kept in this browser,
// keyed by the user_id that /api/auth/register returned. Move to the database when the
// backend adds b1pay/b1attend profile tables.
export type ServiceProfile = {
  b1attend?: { university?: string; studentId: string; program: string }
}

const key = 'bioone.serviceProfiles.v1'

export function readServiceProfiles(): Record<string, ServiceProfile> {
  try { return JSON.parse(localStorage.getItem(key) ?? '{}') } catch { return {} }
}

export async function saveServiceProfile(userId: string, input: { b1attend?: { university?: string; studentId: string; program: string } }) {
  const profile: ServiceProfile = {}
  if (input.b1attend) profile.b1attend = input.b1attend
  try { localStorage.setItem(key, JSON.stringify({ ...readServiceProfiles(), [userId]: profile })) } catch { /* storage unavailable */ }
}
