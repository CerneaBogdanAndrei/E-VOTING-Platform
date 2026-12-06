import { contestGroups, type Election } from '../../api'
import { candidateLabel } from '../../lib/format'

/**
 * Opțiunile de pe buletin, în ordinea din vectorul de vot. Cu mai multe scrutine pe același buletin,
 * fiecare are titlul lui deasupra listei (alegătorul alege câte o opțiune în fiecare).
 */
export function ContestList({ election }: { election: Pick<Election, 'contests' | 'candidates'> }) {
  const groups = contestGroups(election)
  const list = (g: (typeof groups)[number]) => (
    <ol className="list" start={g.candidates[0] ? g.candidates[0].position + 1 : 1}>
      {g.candidates.map((c) => (
        <li key={c.id} className={c.kind === 'blank' ? 'muted' : undefined}>
          <strong>{candidateLabel(c)}</strong>
          {c.description && <span className="muted small option-description">{c.description}</span>}
        </li>
      ))}
    </ol>
  )
  if (groups.length === 1) return list(groups[0])
  return (
    <div className="contests">
      {groups.map((g) => (
        <div key={g.contest.id} className="contest">
          <h4>{g.contest.title}</h4>
          {list(g)}
        </div>
      ))}
    </div>
  )
}
