// Sound for the B1Attend classroom terminal: short Web Audio tones plus a spoken line.
// Same approach as the B1Pay POS (features/b1pay/pos/voice.ts): Mongolian lines are pre-generated
// MP3 files in public/voice/{common|b1attend}/<line>.mp3 (see public/voice/README.md;
// frontend/scripts/generate_b1attend_voices.py can make them, keep LINES in sync). Browsers ship no Mongolian voice, so a missing file falls back to a browser voice if one
// exists, and otherwise only the tones play.

export const VOICE_LINES = {
  place_palm: { mn: 'Алгаа камерт харуулна уу.', en: 'Please show your palm to the camera.' },
  look_camera: { mn: 'Камер луу харна уу.', en: 'Please look at the camera.' },
  checked_in: { mn: 'Ирц амжилттай бүртгэгдлээ.', en: 'You are checked in.' },
  late: { mn: 'Ирц бүртгэгдлээ. Та хоцорсон байна.', en: 'Checked in. You are late.' },
  already: { mn: 'Та аль хэдийн бүртгүүлсэн байна.', en: 'You are already checked in.' },
  not_recognized: { mn: 'Таныг таньж чадсангүй. Дахин оролдоно уу.', en: 'We could not recognise you. Please try again.' },
  not_enrolled: { mn: 'Та энэ ангийн жагсаалтад байхгүй байна.', en: 'You are not on this class roster.' },
  closed: { mn: 'Энэ хичээлийн ирц хаагдсан байна.', en: 'Check-in for this class is closed.' },
} as const

export type VoiceLine = keyof typeof VOICE_LINES

/** Lines shared by every BioOne terminal live in public/voice/common/, the rest in public/voice/b1attend/. */
const COMMON: ReadonlySet<VoiceLine> = new Set(['place_palm', 'look_camera', 'not_recognized'])
const voiceUrl = (line: VoiceLine) => `${import.meta.env.BASE_URL}voice/${COMMON.has(line) ? 'common' : 'b1attend'}/${line}.mp3`
type Lang = 'mn' | 'en'

const missing = new Set<VoiceLine>()
let current: HTMLAudioElement | null = null

function browserVoice(text: string, lang: Lang) {
  if (!('speechSynthesis' in window)) return
  const voice = speechSynthesis.getVoices().find(v => v.lang.toLowerCase().startsWith(lang))
  if (!voice) return
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.voice = voice
  speechSynthesis.cancel()
  speechSynthesis.speak(utterance)
}

export function say(line: VoiceLine, language: Lang) {
  const text = VOICE_LINES[line][language]
  current?.pause()
  if (language === 'en' || missing.has(line)) return browserVoice(text, language)
  const audio = new Audio(voiceUrl(line))
  current = audio
  audio.addEventListener('error', () => { missing.add(line); if (current === audio) browserVoice(text, 'mn') }, { once: true })
  void audio.play().catch(() => { /* autoplay blocked or file missing: the error handler covers the fallback */ })
}

let ctx: AudioContext | null = null
function tone(freqs: number[], step = 0.12) {
  try {
    ctx ??= new AudioContext()
    const now = ctx.currentTime
    freqs.forEach((freq, i) => {
      const osc = ctx!.createOscillator()
      const gain = ctx!.createGain()
      osc.frequency.value = freq
      gain.gain.setValueAtTime(0.0001, now + i * step)
      gain.gain.exponentialRampToValueAtTime(0.2, now + i * step + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * step + step * 1.6)
      osc.connect(gain).connect(ctx!.destination)
      osc.start(now + i * step)
      osc.stop(now + i * step + step * 1.8)
    })
  } catch { /* audio blocked: the screen still shows the result */ }
}

export const feedback = {
  prompt: (line: VoiceLine, language: Lang) => say(line, language),
  scan: () => tone([880], 0.08),
  success: (late: boolean, language: Lang) => { tone(late ? [523, 659, 587] : [523, 659, 784, 1047]); say(late ? 'late' : 'checked_in', language) },
  info: (line: VoiceLine, language: Lang) => { tone([660, 660], 0.1); say(line, language) },
  failure: (line: VoiceLine, language: Lang) => { tone([330, 220], 0.18); say(line, language) },
}
