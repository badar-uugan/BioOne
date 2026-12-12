import { useEffect, useState } from 'react'

const COLS = 5, ROWS = 3, BOX = 40, GAP = 12, TOP = 100
const W = COLS * BOX + (COLS - 1) * GAP + 40 // 288
const colX = (c: number) => 20 + c * (BOX + GAP) + BOX / 2
const rowY = (r: number) => TOP + r * (BOX + GAP)
const ROOT = { x: W / 2, y: 8, size: 52 }
const BUS = 78

function Person({ x, y, size }: { x: number; y: number; size: number }) {
  const s = size / 40
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill="none" strokeLinecap="round" strokeWidth="2.2" stroke="currentColor">
      <circle cx="20" cy="15" r="6.5" />
      <path d="M8 33c1.6-7 6.4-10.5 12-10.5S30.4 26 32 33" />
    </g>
  )
}

/**
 * The 1:N palm search, drawn as it works: one palm (top) is compared against the customers of the gallery (grid).
 * A highlighted candidate hops from cell to cell while the server searches. It is a loading picture, not a result:
 * which cell lights up carries no meaning and no customer data is shown.
 */
export function SearchTree({ reduce }: { reduce: boolean }) {
  const [active, setActive] = useState(7)
  useEffect(() => {
    if (reduce) return
    const timer = setInterval(() => setActive(prev => {
      let next = prev
      while (next === prev) next = Math.floor(Math.random() * COLS * ROWS)
      return next
    }), 170)
    return () => clearInterval(timer)
  }, [reduce])
  const ac = active % COLS, ar = Math.floor(active / COLS)
  return (
    <svg className="st" viewBox={`0 0 ${W} ${TOP + ROWS * BOX + (ROWS - 1) * GAP + 12}`} aria-hidden="true">
      {/* quiet lines: bus and one drop per column */}
      <g className="st-lines">
        <line x1={ROOT.x} y1={ROOT.y + ROOT.size} x2={ROOT.x} y2={BUS} />
        <line x1={colX(0)} y1={BUS} x2={colX(COLS - 1)} y2={BUS} />
        {Array.from({ length: COLS }, (_, c) => <line key={c} x1={colX(c)} y1={BUS} x2={colX(c)} y2={rowY(ROWS - 1) + BOX} />)}
      </g>
      {/* the lit path from the palm to the candidate */}
      <g className="st-path">
        <line x1={ROOT.x} y1={ROOT.y + ROOT.size} x2={ROOT.x} y2={BUS} />
        <line key={`a${active}`} className="st-hop" x1={ROOT.x} y1={BUS} x2={colX(ac)} y2={BUS} />
        <line key={`b${active}`} className="st-hop" x1={colX(ac)} y1={BUS} x2={colX(ac)} y2={rowY(ar)} />
      </g>
      <g className="st-root">
        <rect x={ROOT.x - ROOT.size / 2} y={ROOT.y} width={ROOT.size} height={ROOT.size} rx="14" />
        <Person x={ROOT.x - ROOT.size / 2} y={ROOT.y} size={ROOT.size} />
      </g>
      {Array.from({ length: COLS * ROWS }, (_, i) => {
        const c = i % COLS, r = Math.floor(i / COLS)
        const on = i === active
        const x = colX(c) - BOX / 2, y = rowY(r)
        return (
          <g key={i} className={`st-cell${on ? ' is-on' : ''}`}>
            <rect x={x} y={y} width={BOX} height={BOX} rx="10" />
            <Person x={x} y={y} size={BOX} />
            {on && <circle className="st-dot" cx={x + BOX - 6} cy={y + 6} r="3.2" />}
          </g>
        )
      })}
    </svg>
  )
}
