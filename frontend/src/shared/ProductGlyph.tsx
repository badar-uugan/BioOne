type ProductGlyphProps = {
  name: string
  className?: string
}

export function ProductGlyph({ name, className = '' }: ProductGlyphProps) {
  const common = {
    className: `product-glyph ${className}`.trim(),
    viewBox: '0 0 320 220',
    fill: 'none',
    'aria-hidden': true as const,
  }

  if (name === 'B1Pay') {
    return (
      <svg {...common}>
        <rect x="42" y="34" width="236" height="152" rx="20" stroke="currentColor" strokeOpacity=".28" />
        <rect x="64" y="56" width="112" height="108" rx="12" stroke="currentColor" strokeOpacity=".55" />
        <path d="M82 130C92 104 112 88 136 86C146 86 154 94 154 106C154 122 138 134 120 134" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        <path d="M98 148C108 128 122 118 138 116" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" opacity=".55" />
        <circle cx="230" cy="82" r="18" stroke="currentColor" strokeOpacity=".4" />
        <path d="M222 82H238M230 74V90" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
        <path d="M208 128H254M208 140H240M208 152H248" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeOpacity=".55" />
        <circle className="glyph-dot" cx="136" cy="86" r="3" fill="currentColor" />
      </svg>
    )
  }

  if (name === 'B1Attend') {
    return (
      <svg {...common}>
        <circle cx="160" cy="110" r="66" stroke="currentColor" strokeOpacity=".25" />
        <circle cx="160" cy="110" r="46" stroke="currentColor" strokeOpacity=".4" />
        <circle cx="160" cy="110" r="24" stroke="currentColor" strokeOpacity=".6" />
        <circle cx="160" cy="110" r="5" fill="currentColor" />
        <path d="M160 24V52M160 168V196M74 110H102M218 110H246" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeOpacity=".65" />
        <path d="M96 170L120 146M224 170L200 146M96 50L120 74M224 50L200 74" stroke="currentColor" strokeOpacity=".3" />
        <rect x="250" y="70" width="44" height="80" rx="8" stroke="currentColor" strokeOpacity=".28" />
        <path d="M260 88H284M260 100H278M260 112H284M260 124H272" stroke="currentColor" strokeWidth="1" strokeOpacity=".5" />
      </svg>
    )
  }

  if (name === 'B1Health') {
    return (
      <svg {...common}>
        <rect x="40" y="50" width="240" height="120" rx="16" stroke="currentColor" strokeOpacity=".25" />
        <path
          d="M58 112H96L108 84L124 140L140 100L154 112H198L210 92L224 132L238 112H262"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle className="glyph-dot" cx="154" cy="112" r="4" fill="currentColor" />
        <path d="M58 74H120M58 86H96" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" strokeOpacity=".45" />
        <path d="M232 74H262M232 86H250" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" strokeOpacity=".45" />
      </svg>
    )
  }

  if (name === 'B1Access') {
    return (
      <svg {...common}>
        <path d="M92 190V104C92 66 122 38 160 38C198 38 228 66 228 104V190" stroke="currentColor" strokeOpacity=".35" />
        <path d="M116 190V108C116 82 136 62 160 62C184 62 204 82 204 108V190" stroke="currentColor" strokeOpacity=".2" />
        <path d="M160 110V154" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        <circle cx="160" cy="100" r="12" stroke="currentColor" strokeOpacity=".55" />
        <path d="M160 88V76" stroke="currentColor" strokeOpacity=".4" />
        <path d="M40 190H280" stroke="currentColor" strokeOpacity=".25" />
        <path d="M248 128C264 128 276 140 276 156" stroke="currentColor" strokeDasharray="3 5" strokeOpacity=".5" />
        <circle className="glyph-dot" cx="276" cy="156" r="3" fill="currentColor" />
      </svg>
    )
  }

  if (name === 'B1Time') {
    return (
      <svg {...common}>
        <circle cx="160" cy="110" r="68" stroke="currentColor" strokeOpacity=".28" />
        <circle cx="160" cy="110" r="48" stroke="currentColor" strokeOpacity=".16" />
        {Array.from({ length: 12 }, (_, index) => {
          const angle = (index / 12) * Math.PI * 2
          const x1 = 160 + Math.cos(angle) * 60
          const y1 = 110 + Math.sin(angle) * 60
          const x2 = 160 + Math.cos(angle) * 66
          const y2 = 110 + Math.sin(angle) * 66
          return <line key={index} x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" strokeWidth="1.2" strokeOpacity={index % 3 === 0 ? '.7' : '.3'} />
        })}
        <path d="M160 110V72" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M160 110L194 128" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeOpacity=".65" />
        <circle className="glyph-dot" cx="160" cy="110" r="4" fill="currentColor" />
        <path d="M254 168L266 180L288 152" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }

  if (name === 'B1Dev') {
    return (
      <svg {...common}>
        <path d="M104 60L64 110L104 160" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M216 60L256 110L216 160" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M184 52L136 168" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeOpacity=".45" />
        <rect x="118" y="88" width="84" height="44" rx="6" stroke="currentColor" strokeOpacity=".3" />
        <path d="M130 102H170M130 114H158M130 126H164" stroke="currentColor" strokeWidth="1" strokeOpacity=".5" />
      </svg>
    )
  }

  return (
    <svg {...common}>
      <circle cx="160" cy="110" r="38" stroke="currentColor" strokeOpacity=".5" />
      <circle cx="160" cy="110" r="18" stroke="currentColor" strokeOpacity=".3" />
      <circle cx="160" cy="110" r="4" fill="currentColor" />
      <ellipse cx="160" cy="110" rx="82" ry="34" stroke="currentColor" strokeOpacity=".25" transform="rotate(-24 160 110)" />
      <ellipse cx="160" cy="110" rx="82" ry="34" stroke="currentColor" strokeOpacity=".18" transform="rotate(42 160 110)" />
      <circle cx="238" cy="74" r="3" fill="currentColor" />
      <circle cx="84" cy="146" r="3" fill="currentColor" />
    </svg>
  )
}
