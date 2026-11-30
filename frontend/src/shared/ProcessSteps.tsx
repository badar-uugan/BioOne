import { useLanguage } from '../app/language'
import { Camera, Fingerprint, ScanLine, ShieldCheck } from 'lucide-react'
import type { RefObject } from 'react'

const processSteps = [
  {
    title: 'Capture',
    text: 'Frame the open palm in visible light. Focus, exposure and coverage are checked before anything else.',
    icon: Camera,
  },
  {
    title: 'Extract',
    text: 'Detect the palm, align it and encode the principal lines and ridge texture as a compact template.',
    icon: Fingerprint,
  },
  {
    title: 'Match',
    text: 'Compare the new template with the enrolled reference. Similarity is evidence, not a decision.',
    icon: ScanLine,
  },
  {
    title: 'Verify',
    text: 'Apply liveness, capture quality and an evaluated threshold. The result stays bounded and auditable.',
    icon: ShieldCheck,
  },
]

export function ProcessSteps({ progressRef }: { progressRef?: RefObject<HTMLDivElement | null> }) {
  const { t } = useLanguage()
  return (
    <div className="process">
      <div className="process-line" aria-hidden="true">
        <span ref={progressRef} />
      </div>
      <ol className="process-grid">
        {processSteps.map((step, index) => {
          const Icon = step.icon
          return (
            <li className="process-step" key={step.title}>
              <span className="process-num">0{index + 1}</span>
              <Icon size={18} strokeWidth={1.3} aria-hidden="true" />
              <h3>{t(step.title)}</h3>
              <p>{t(step.text)}</p>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
