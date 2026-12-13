// Spoken lines for the B1Care kiosk. Same approach as the B1Pay POS and the B1Pass gate: pre-generated Mongolian MP3s in
// public/voice/b1care/<line>.mp3 (none are generated yet), else a browser voice if the browser has one, else silence.
// A line is only spoken on a real state change and never twice in a row. No diagnosis or personal detail is ever spoken.
export const LINES = {
  welcome: { mn: 'BioOne эмнэлгийн бүртгэлийн системд тавтай морилно уу.', en: 'Welcome to the BioOne clinic check-in.' },
  show_palm: { mn: 'Алгаа камерт харуулна уу.', en: 'Please show your palm to the camera.' },
  look_camera: { mn: 'Камер луу харна уу.', en: 'Please look at the camera.' },
  verifying: { mn: 'Таны мэдээллийг баталгаажуулж байна.', en: 'Verifying your details.' },
  checking: { mn: 'Таны үзлэгийн цагийг шалгаж байна.', en: 'Checking your appointment.' },
  success: { mn: 'Таны бүртгэл амжилттай боллоо.', en: 'You are checked in.' },
  wait: { mn: 'Та хүлээлгийн хэсэгт түр хүлээнэ үү.', en: 'Please wait in the waiting area.' },
  no_appointment: { mn: 'Таны захиалсан үзлэг олдсонгүй.', en: 'We could not find your appointment.' },
  already: { mn: 'Та өмнө нь бүртгүүлсэн байна.', en: 'You have already checked in.' },
  unknown: { mn: 'Таныг таньж чадсангүй. Дахин оролдоно уу.', en: 'We could not recognise you. Please try again.' },
} as const
export type Line = keyof typeof LINES

const missing = new Set<Line>()
let last: Line | null = null
let audio: HTMLAudioElement | null = null

function browserVoice(text: string, lang: 'mn' | 'en') {
  if (!('speechSynthesis' in window)) return
  const voice = speechSynthesis.getVoices().find(item => item.lang.toLowerCase().startsWith(lang))
  if (!voice) return
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.voice = voice
  speechSynthesis.cancel()
  speechSynthesis.speak(utterance)
}

export function say(line: Line, language: 'mn' | 'en', muted: boolean) {
  if (muted || last === line) return
  last = line
  audio?.pause()
  const text = LINES[line][language]
  if (language === 'en' || missing.has(line)) return browserVoice(text, language)
  const next = new Audio(`${import.meta.env.BASE_URL}voice/b1care/${line}.mp3`)
  audio = next
  next.addEventListener('error', () => { missing.add(line); if (audio === next) browserVoice(text, 'mn') }, { once: true })
  void next.play().catch(() => { /* autoplay blocked or file missing */ })
}
export const resetVoice = () => { last = null; audio?.pause(); if ('speechSynthesis' in window) speechSynthesis.cancel() }
