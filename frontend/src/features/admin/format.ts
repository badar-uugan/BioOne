export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase()

export function dateTime(iso: string, withTime = true): string {
  const date = new Date(iso)
  const day = date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
  return withTime ? `${day}, ${date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}` : day
}

const names: Record<string, string> = {
  login: 'Sign in', admin_login: 'Admin sign in', register: 'Registration', palm_enroll: 'Palm enrolled', face_enroll: 'Face enrolled',
  palm_verify: 'Palm check', face_verify: 'Face check', palm_identify: 'Palm search', face_identify: 'Face search',
  enroll_reauth: 'Password re-check', admin_user_update: 'Admin edited account', admin_biometric_enroll: 'Admin enrolled biometric',
  admin_biometric_revoke: 'Admin removed biometric', admin_settings_update: 'Admin changed thresholds',
  pay_palm_identify: 'POS palm search', pay_palm_identified: 'POS palm match', pay_face_identify: 'POS face search', pay_face_identified: 'POS face match', pay_face_verify: 'POS face check', pay_pin: 'POS PIN',
  pay_confirmed: 'Payment confirmed', wallet_topup: 'Wallet top-up', wallet_pin_set: 'Wallet PIN set', attend_check_in: 'Attendance check-in',
}
export const eventName = (name: string) => names[name] ?? name.replaceAll('_', ' ')

/** One short line from an event's detail JSON: scores and thresholds only, never anything sensitive. */
export function eventDetail(detail: Record<string, unknown>): string {
  const parts: string[] = []
  if (typeof detail.score === 'number') parts.push(`score ${detail.score.toFixed(3)}`)
  if (typeof detail.best === 'number') parts.push(`best ${detail.best.toFixed(3)}`)
  if (typeof detail.threshold === 'number') parts.push(`threshold ${detail.threshold.toFixed(3)}`)
  if (typeof detail.gallery === 'number') parts.push(`gallery ${detail.gallery}`)
  if (Array.isArray(detail.fields)) parts.push(detail.fields.join(', '))
  if (typeof detail.modality === 'string') parts.push(detail.modality)
  return parts.join(' · ')
}
