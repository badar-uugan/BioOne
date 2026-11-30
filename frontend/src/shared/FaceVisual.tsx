import { useLanguage } from '../app/language'
import { useId } from 'react'

const landmarks = [
  [168, 218],
  [186, 214],
  [204, 212],
  [222, 212],
  [240, 214],
  [252, 218],
  [160, 238],
  [176, 244],
  [196, 246],
  [224, 246],
  [244, 244],
  [260, 238],
  [210, 246],
  [210, 270],
  [202, 288],
  [218, 288],
  [172, 330],
  [188, 324],
  [210, 322],
  [232, 324],
  [248, 330],
  [182, 342],
  [210, 348],
  [238, 342],
  [132, 300],
  [288, 300],
  [124, 262],
  [296, 262],
]

export function FaceVisual({ className = '' }: { className?: string }) {
  const { t } = useLanguage()
  const id = useId().replace(/:/g, '')
  const line = `line-${id}`
  const glow = `glow-${id}`
  return (
    <div className={`face-visual ${className}`.trim()}>
      <svg viewBox="0 0 420 520" role="img" aria-label={t("Abstract 2D face landmark diagram, planned modality")}>
        <defs>
          <linearGradient id={line} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#8fe3c0" stopOpacity=".9" />
            <stop offset="1" stopColor="#c9f36e" stopOpacity=".45" />
          </linearGradient>
          <radialGradient id={glow} cx="50%" cy="45%" r="55%">
            <stop offset="0" stopColor="#8fe3c0" stopOpacity=".16" />
            <stop offset="1" stopColor="#8fe3c0" stopOpacity="0" />
          </radialGradient>
        </defs>

        <ellipse cx="210" cy="250" rx="180" ry="220" fill={`url(#${glow})`} />

        <g fill="none" stroke={`url(#${line})`} strokeWidth="1.1" opacity=".78">
          <path d="M210 58C288 58 330 120 326 214C322 302 286 374 210 404C134 374 98 302 94 214C90 120 132 58 210 58Z" />
          <path d="M130 300C150 360 180 388 210 396C240 388 270 360 290 300" opacity=".5" />
          <path d="M168 218C176 210 190 208 202 212C190 222 176 224 168 218Z" />
          <path d="M252 218C244 210 230 208 218 212C230 222 244 224 252 218Z" />
          <path d="M150 202C164 192 184 190 198 198" opacity=".55" />
          <path d="M270 202C256 192 236 190 222 198" opacity=".55" />
          <path d="M210 226L202 284C200 292 206 298 218 296" />
          <path d="M172 330C190 320 230 320 248 330C232 350 188 350 172 330Z" />
          <path d="M172 330C186 336 234 336 248 330" opacity=".5" />
          <path d="M126 246C120 268 122 292 132 310" opacity=".35" />
          <path d="M294 246C300 268 298 292 288 310" opacity=".35" />
          <path d="M152 370C170 390 190 398 210 402C230 398 250 390 268 370" opacity=".25" />
        </g>

        <g opacity=".55">
          {landmarks.map(([x, y], index) => (
            <g key={`${x}-${y}`}>
              <circle cx={x} cy={y} r="7" fill="none" stroke="#c9f36e" strokeWidth=".5" opacity=".4" />
              <circle cx={x} cy={y} r="2.4" fill="#c9f36e" />
              {index > 0 && index < 13 && (
                <line
                  x1={landmarks[index - 1][0]}
                  y1={landmarks[index - 1][1]}
                  x2={x}
                  y2={y}
                  stroke="#c9f36e"
                  strokeWidth=".45"
                  opacity=".28"
                />
              )}
            </g>
          ))}
        </g>

        <g opacity=".5" stroke="#8fe3c0" strokeWidth=".6" fill="none">
          <path d="M168 218L210 246L252 218M168 218L160 238M252 218L260 238M160 238L210 246L260 238" />
          <path d="M196 246L210 270L224 246M210 270L202 288M210 270L218 288" />
          <path d="M172 330L210 322L248 330M210 322L210 348" />
          <path d="M124 262L132 300L182 342M296 262L288 300L238 342" />
        </g>

        <g className="face-scan">
          <rect x="68" y="238" width="284" height="44" fill="#c9f36e" opacity=".045" />
          <line x1="68" y1="238" x2="352" y2="238" stroke="#c9f36e" strokeWidth=".9" opacity=".65" />
        </g>
      </svg>
      <span className="face-label">{t("2D face / planned")}</span>
      <span className="face-corner tl" aria-hidden="true" />
      <span className="face-corner tr" aria-hidden="true" />
      <span className="face-corner bl" aria-hidden="true" />
      <span className="face-corner br" aria-hidden="true" />
    </div>
  )
}
