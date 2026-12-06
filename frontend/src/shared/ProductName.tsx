import './product-name.css'

/** Product wordmark: the "B1" prefix is blue, the rest (Pay, Attend, ...) keeps the surrounding text colour. */
export function ProductName({ name }: { name: string }) {
  if (!name.startsWith('B1')) return <>{name}</>
  // One wrapper element so flex parents (with a gap) do not split "B1" from "Pay".
  return <span className="pname"><span className="pname-b1">B1</span>{name.slice(2)}</span>
}
