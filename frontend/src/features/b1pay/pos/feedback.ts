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

/** A short, clean confirmation chime: two soft bell notes (sine plus a quiet octave) with a slow fade. */
function chime() {
  try {
    ctx ??= new AudioContext()
    const now = ctx.currentTime
    const notes: [number, number][] = [[1318.5, 0], [1975.5, 0.11]] // E6, then B6
    for (const [freq, delay] of notes) {
      for (const [mult, level] of [[1, 0.12], [2, 0.025]] as const) {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.value = freq * mult
        gain.gain.setValueAtTime(0.0001, now + delay)
        gain.gain.exponentialRampToValueAtTime(level, now + delay + 0.012)
        gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.9)
        osc.connect(gain).connect(ctx.destination)
        osc.start(now + delay)
        osc.stop(now + delay + 0.95)
      }
    }
  } catch { /* audio blocked: the animation still shows the match */ }
}

type Lang = 'mn' | 'en'

export const feedback = {
  prompt: (line: VoiceLine, language: Lang) => say(line, language),
  scan: () => tone([880], 0.08),
  matched: () => tone([660, 990], 0.09),
  /** Played the moment the recognition wave has covered the terminal. */
  recognized: () => chime(),
  success: (language: Lang) => {
    tone([523, 659, 784, 1047])
    say('success', language)
  },
  failure: (reason: string, language: Lang) => {
    tone([330, 220], 0.18)
    say(lineForReason(reason), language)
  },
}
