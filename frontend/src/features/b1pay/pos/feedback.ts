// Sound feedback. Tones are generated with Web Audio so no asset is needed.
// Speech uses the browser's Mongolian voice when one exists; most browsers ship none,
// so TODO: record short Mongolian clips into public/audio/ and play those instead.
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
  } catch { /* audio blocked: visual feedback still shows */ }
}

function speak(mn: string, en: string, language: 'mn' | 'en') {
  if (!('speechSynthesis' in window)) return
  const lang = language === 'mn' ? 'mn' : 'en'
  const voice = speechSynthesis.getVoices().find(v => v.lang.toLowerCase().startsWith(lang))
  if (!voice) return
  const utterance = new SpeechSynthesisUtterance(language === 'mn' ? mn : en)
  utterance.voice = voice
  speechSynthesis.cancel()
  speechSynthesis.speak(utterance)
}

export const feedback = {
  scan: () => tone([880], 0.08),
  matched: () => tone([660, 990], 0.09),
  success: (language: 'mn' | 'en') => {
    tone([523, 659, 784, 1047])
    speak('Төлбөр амжилттай', 'Payment successful', language)
  },
  failure: (language: 'mn' | 'en') => {
    tone([330, 220], 0.18)
    speak('Төлбөр амжилтгүй', 'Payment failed', language)
  },
}
