import './site-backdrop.css'
import GradientASCII from '../components/GradientASCII'

const DARK = ['#1e3fd8', '#f6f8ff', '#a5d8ff', '#38bdf8']
/** Deep, white, pale and bright stops for each product, so a product page glows in its own colour. */
const PRODUCT_STOPS = {
  pay: DARK,
  attend: ['#0b8a5c', '#f2fff9', '#a8f0d2', '#34d399'],
  pass: ['#b8860b', '#fffaf0', '#ffe29a', '#f5c518'],
  care: ['#b81d2f', '#fff5f6', '#ffc2c8', '#f4727f'],
}
export type Product = keyof typeof PRODUCT_STOPS
const LIGHT = ['#7ea2ff', '#ffffff', '#cfe0ff', '#8cc8ff']

type Props = { tone?: 'dark' | 'light'; shape?: 'horizon' | 'pinch' | 'rise'; soft?: boolean; product?: Product }

/** The React Bits ASCII gradient of the home page, used as the background of every BioOne page. */
export function SiteBackdrop({ tone = 'dark', shape = 'horizon', soft = false, product }: Props) {
  return (
    <GradientASCII
      key={`${tone}-${product ?? ''}`} shape={shape} colors={product ? PRODUCT_STOPS[product] : tone === 'dark' ? DARK : LIGHT} characters=" =+xX0S8#@"
      cellSize={18} density={0.8} glyphOpacity={soft ? 0.5 : tone === 'dark' ? 0.85 : 0.55} glow={0.2} flicker={0.06} flow={0.5} speed={0.65}
      gradientOpacity={soft ? 0.55 : 0.9} grain={0.08} mouseInteraction={false} clickEffect="none" dpr={1.25}
    />
  )
}

/** The same dark ASCII gradient as the profile and home pages, fixed behind a landing page. The parent needs the `has-ascii` class. */
export function PageBackdrop({ product }: { product?: Product }) {
  return (
    <div className="page-ascii-top" aria-hidden="true">
      <SiteBackdrop product={product} />
    </div>
  )
}
