import { useLanguage } from '../app/language'
import { useEffect, useState } from 'react'
import { Check, Copy } from 'lucide-react'

type CodeBlockProps = {
  code: string
  filename?: string
  label?: string
}

export function CodeBlock({ code, filename = 'server.ts', label = 'Design preview' }: CodeBlockProps) {
  const { t } = useLanguage()
  const [copied, setCopied] = useState(false)
  const lines = code.split('\n')

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 2000)
    return () => window.clearTimeout(timer)
  }, [copied])

  const copy = async () => {
    if (!navigator.clipboard) return
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
    } catch {
      /* Clipboard access can be denied; the code remains selectable. */
    }
  }

  return (
    <div className="code-block">
      <div className="code-head">
        <span>{filename}</span>
        <span>{t(label)}</span>
        <button type="button" className="code-copy" onClick={copy}>
          {copied ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
          {t(copied ? 'Copied' : 'Copy')}
        </button>
      </div>
      <pre className="code-body">
        <code>
          {lines.map((line, index) => (
            <span className="code-line" key={`${index}-${line}`}>
              <i>{String(index + 1).padStart(2, '0')}</i>
              <span className={line.trim().startsWith('//') ? 'code-comment' : undefined}>{line}</span>
            </span>
          ))}
        </code>
      </pre>
    </div>
  )
}
