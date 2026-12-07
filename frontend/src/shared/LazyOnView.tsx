import { useEffect, useRef, useState, type ReactNode } from 'react'

/** Fills its (positioned) parent and mounts the children only once it is near the viewport, so heavy WebGL backgrounds below the fold do not compete with the first paint. */
export function LazyOnView({ children, margin = '200px 0px' }: { children: ReactNode; margin?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(() => typeof IntersectionObserver === 'undefined')

  useEffect(() => {
    const node = ref.current
    if (!node || near) return undefined
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setNear(true)
        observer.disconnect()
      }
    }, { rootMargin: margin })
    observer.observe(node)
    return () => observer.disconnect()
  }, [near, margin])

  return <div ref={ref} style={{ position: 'absolute', inset: 0 }}>{near ? children : null}</div>
}
