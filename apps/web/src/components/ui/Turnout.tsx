import { quorumLabel, quorumState, type Election } from '../../api'
import { percent, plural } from '../../lib/format'

/**
 * Participarea ca bară, cu semnul cvorumului pe ea (ca în aplicația de telefon). Cititoarele de ecran primesc
 * aceeași informație ca text, din eticheta barei.
 */
export function TurnoutMeter({ election: e }: { election: Pick<Election, 'quorum' | 'stats'> }) {
  const q = quorumState(e)
  const hasQuorum = e.quorum.numerator > 0
  const share = e.stats.eligible > 0 ? Math.min(1, e.stats.voters / e.stats.eligible) : 0
  const quorumAt = hasQuorum && e.stats.eligible > 0 ? Math.min(1, q.required / e.stats.eligible) : null
  const label = `Participare ${percent(e.stats.voters, e.stats.eligible)}: ${e.stats.voters} din ${e.stats.eligible} alegători.${
    hasQuorum ? ` Cvorum ${q.required}, ${q.reached ? 'atins' : `mai trebuie ${q.missing}`}.` : ''
  }`
  return (
    <div className="turnout-main">
      <div className="turnout-figure">
        <strong>{percent(e.stats.voters, e.stats.eligible)}</strong>
        <span className="muted">
          participare, {e.stats.voters} din {plural(e.stats.eligible, 'alegător', 'alegători')}
        </span>
      </div>
      <div className="meter" role="img" aria-label={label}>
        <div className={`meter-fill${share === 0 ? ' zero' : ''}`} style={{ width: `${share * 100}%` }} />
        {quorumAt !== null && <div className="meter-quorum" style={{ left: `${quorumAt * 100}%` }} />}
      </div>
      <div className="meter-legend">
        {hasQuorum ? (
          <>
            <span>
              Cvorum {quorumLabel(e.quorum)}: {plural(q.required, 'vot', 'voturi')}
            </span>
            {q.reached ? <span className="reached">Cvorum atins</span> : <span>mai trebuie {q.missing}</span>}
          </>
        ) : (
          <span>Fără cvorum: rezultatul contează oricâți votează.</span>
        )}
      </div>
    </div>
  )
}

/** Participarea și cifrele de lângă ea (eligibili, înregistrați, buletine), pe pagina publică a scrutinului. */
export function Turnout({ election: e }: { election: Pick<Election, 'quorum' | 'stats'> }) {
  return (
    <section className="card turnout" aria-label="Participarea">
      <TurnoutMeter election={e} />
      <dl className="turnout-numbers">
        <div>
          <dt>Eligibili</dt>
          <dd>{e.stats.eligible}</dd>
        </div>
        <div>
          <dt>Înregistrați</dt>
          <dd>{e.stats.registered}</dd>
        </div>
        <div>
          <dt>Buletine</dt>
          <dd>{e.stats.ballots}</dd>
        </div>
      </dl>
    </section>
  )
}
