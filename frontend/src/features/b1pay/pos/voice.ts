// Spoken feedback for the demo POS.
// Mongolian lines are pre-generated MP3 files in public/voice/{common|b1pay}/<line>.mp3
// (see public/voice/README.md; frontend/scripts/generate_b1pay_voices.py can make them, keep its LINES in sync).
// Browsers ship no Mongolian TTS voice, so if a file is missing the POS falls back to the
// browser voice when one exists, and otherwise stays silent (tones still play).

export const VOICE_LINES = {
  present: { mn: 'Алга эсвэл нүүрээ камерт харуулна уу.', en: 'Please show your palm or face to the camera.' },
  place_palm: { mn: 'Алгаа камерт харуулна уу.', en: 'Please show your palm to the camera.' },
  look_camera: { mn: 'Камер луу харна уу.', en: 'Please look at the camera.' },
  success: { mn: 'Төлбөр амжилттай.', en: 'Payment successful.' },
  insufficient: { mn: 'Үлдэгдэл хүрэлцэхгүй байна.', en: 'Insufficient balance.' },
  not_recognized: { mn: 'Таныг таньж чадсангүй. Дахин оролдоно уу.', en: 'We could not recognise you. Please try again.' },
  pin_required: { mn: 'ПИН кодоо оруулна уу.', en: 'Please enter your PIN.' },
  failed: { mn: 'Төлбөр амжилтгүй боллоо.', en: 'Payment failed.' },
  expired: { mn: 'Хугацаа дууслаа. Дахин эхлүүлнэ үү.', en: 'Time is up. Please start again.' },
} as const

export type VoiceLine = keyof typeof VOICE_LINES

/** Maps a payment/identify reason code to the line that should be spoken. */
export function lineForReason(reason: string): VoiceLine {
  if (reason === 'insufficient_balance') return 'insufficient'
  if (reason === 'no_match') return 'not_recognized'
  if (reason === 'pin_required') return 'pin_required'
  if (reason === 'intent_not_open' || reason === 'identification_expired') return 'expired'
  return 'failed'
}

/** Lines shared by every BioOne terminal live in public/voice/common/, the rest in public/voice/b1pay/. */
const COMMON: ReadonlySet<VoiceLine> = new Set(['present', 'place_palm', 'look_camera', 'not_recognized'])
const voiceUrl = (line: VoiceLine) => `${import.meta.env.BASE_URL}voice/${COMMON.has(line) ? 'common' : 'b1pay'}/${line}.mp3`

const missing = new Set<VoiceLine>()
let current: HTMLAudioElement | null = null

function browserVoice(text: string, lang: 'mn' | 'en') {
  if (!('speechSynthesis' in window)) return
  const voice = speechSynthesis.getVoices().find(v => v.lang.toLowerCase().startsWith(lang))
  if (!voice) return
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.voice = voice
  speechSynthesis.cancel()
  speechSynthesis.speak(utterance)
}

export function say(line: VoiceLine, language: 'mn' | 'en') {
  const text = VOICE_LINES[line][language]
  current?.pause()
  if (language === 'en' || missing.has(line)) return browserVoice(text, language)
  const audio = new Audio(voiceUrl(line))
  current = audio
  audio.addEventListener('error', () => { missing.add(line); if (current === audio) browserVoice(text, 'mn') }, { once: true })
  void audio.play().catch(() => { /* autoplay blocked or file missing: the error handler covers the fallback */ })
}
