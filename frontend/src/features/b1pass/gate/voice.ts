// Spoken lines for the B1Pass gate. Same approach as the B1Pay POS and the B1Attend terminal: pre-generated Mongolian MP3s in
// public/voice/b1pass/<line>.mp3 (none are generated yet), else a browser voice if the browser has one, else silence.
// A line is only spoken on a real state change and never twice in a row.
export const LINES = {
  show_palm: { mn: 'Алгаа камерт харуулна уу.', en: 'Please show your palm to the camera.' },
  look_camera: { mn: 'Камер луу харна уу.', en: 'Please look at the camera.' },
  checking: { mn: 'Таны мэдээллийг шалгаж байна.', en: 'Checking your details.' },
  granted: { mn: 'Нэвтрэх эрх баталгаажлаа. Тавтай морил.', en: 'Access confirmed. Welcome.' },
  used: { mn: 'Тасалбарыг өмнө ашигласан байна.', en: 'This ticket was already used.' },
  expired: { mn: 'Тасалбарын хугацаа дууссан байна.', en: 'This pass has expired.' },
  wrong_gate: { mn: 'Энэ хэсэгт нэвтрэх эрхгүй байна.', en: 'You have no access to this area.' },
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
  const next = new Audio(`${import.meta.env.BASE_URL}voice/b1pass/${line}.mp3`)
  audio = next
  next.addEventListener('error', () => { missing.add(line); if (audio === next) browserVoice(text, 'mn') }, { once: true })
  void next.play().catch(() => { /* autoplay blocked or file missing */ })
}
export const resetVoice = () => { last = null; audio?.pause(); if ('speechSynthesis' in window) speechSynthesis.cancel() }
