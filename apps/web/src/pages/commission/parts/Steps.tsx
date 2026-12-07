import type { Election } from '../../../api'
import { Icon } from '../../../components/ui'

const STEPS = [
  { key: 'draft', label: 'Configurare' },
  { key: 'open', label: 'Vot' },
  { key: 'closed', label: 'Numărare' },
  { key: 'tallied', label: 'Rezultat' },
] as const

/** Etapele scrutinului, cu cea curentă evidențiată; la un scrutin anulat nu se mai arată (anularea e afișată deasupra). */
export function Steps({ election }: { election: Election }) {
  if (election.status === 'cancelled') return null
  const current = STEPS.findIndex((s) => s.key === election.status)
  return (
    <ol className="steps" aria-label="Etapele scrutinului">
      {STEPS.map((s, i) => (
        <li key={s.key} className={i < current ? 'step done' : i === current ? 'step current' : 'step'} aria-current={i === current ? 'step' : undefined}>
          <span className="step-dot">{i < current ? <Icon name="check" size={14} strokeWidth={2.6} /> : i + 1}</span>
          {s.label}
        </li>
      ))}
    </ol>
  )
}
