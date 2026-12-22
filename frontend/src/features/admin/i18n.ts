import { useCallback } from 'react'
import { useLanguage } from '../../app/language'
import { adminMongolian } from './mongolian'

const reasonEnglish: Record<string, string> = {
  bad_credentials: 'Wrong username or password, or this account is not an admin.',
  network: 'Could not reach the server.',
  admin_required: 'Admin access is required.',
  login_required: 'Please sign in again.',
  cannot_suspend_self: 'You cannot suspend your own account.',
  value_already_used: 'That value is already used by another account.',
  invalid_input: 'Some of the values are not valid.',
  consent_required: 'Confirm the person’s consent first.',
  no_service: 'This person has not joined any service yet.',
  poor_quality: 'The capture quality was too low. Try again in better light.',
  inconsistent_samples: 'The samples did not match each other. Capture again.',
  palm_consent_required: 'There is no palm consent on record.',
  face_consent_required: 'There is no face consent on record.',
  no_face: 'No face found.',
  multiple_faces: 'More than one face is in view.',
  spoof_suspected: 'This looks like a photo or a screen. Show your real face to the camera.',
  face_too_small: 'The face is too small. Move closer.',
  face_model_unavailable: 'The face model is not available.',
  error: 'Something went wrong. Try again.',
}

/** Same as useLanguage, but admin strings come from this feature's own dictionary first. */
export function useAdminLanguage() {
  const context = useLanguage()
  const { language } = context
  const t = useCallback((message: string) => (language === 'mn' ? adminMongolian[message] ?? message : message), [language])
  const reason = useCallback((code: string) => (language === 'mn' ? adminMongolian : reasonEnglish)[code] ?? (language === 'mn' ? adminMongolian : reasonEnglish).error, [language])
  return { ...context, t, reason }
}
