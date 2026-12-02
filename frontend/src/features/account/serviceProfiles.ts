// Service-specific registration fields that the backend does not store yet
// (core.users has no B1Pay PIN or B1ID student columns). DEMO ONLY: kept in this browser,
// keyed by the user_id that /api/auth/register returned. Move to the database when the
// backend adds b1pay/b1id profile tables. The PIN is only SHA-256 hashed here, which is
// fine for demo data and NOT acceptable for real accounts.
export type ServiceProfile = {
  b1pay?: { pinHash: string }
  b1id?: { studentId: string; program: string }
}

const key = 'bioone.serviceProfiles.v1'

async function sha256(text: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('')
}

export function readServiceProfiles(): Record<string, ServiceProfile> {
  try { return JSON.parse(localStorage.getItem(key) ?? '{}') } catch { return {} }
}

export async function saveServiceProfile(userId: string, input: { b1pay?: { pin: string }; b1id?: { studentId: string; program: string } }) {
  const profile: ServiceProfile = {}
  if (input.b1pay) profile.b1pay = { pinHash: await sha256(input.b1pay.pin) }
  if (input.b1id) profile.b1id = input.b1id
  try { localStorage.setItem(key, JSON.stringify({ ...readServiceProfiles(), [userId]: profile })) } catch { /* storage unavailable */ }
}
