// Sound feedback: short Web Audio tones (no asset needed) plus a spoken line (see voice.ts).
import { lineForReason, say, type VoiceLine } from './voice'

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

type Lang = 'mn' | 'en'

export const feedback = {
  prompt: (line: VoiceLine, language: Lang) => say(line, language),
  scan: () => tone([880], 0.08),
  matched: () => tone([660, 990], 0.09),
  pin: (language: Lang) => { tone([740], 0.1); say('pin_required', language) },
  success: (language: Lang) => {
    tone([523, 659, 784, 1047])
    say('success', language)
  },
  failure: (reason: string, language: Lang) => {
    tone([330, 220], 0.18)
    say(lineForReason(reason), language)
  },
}
