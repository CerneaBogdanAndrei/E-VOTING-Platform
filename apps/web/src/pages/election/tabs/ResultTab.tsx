import { api, contestGroups, thresholdLabel, type Election } from '../../../api'
import { ErrorBox, Icon, Loading } from '../../../components/ui'
import { candidateLabel, formatDateTime, percent, plural } from '../../../lib/format'
import { useAsync } from '../../../lib/useAsync'

/** Rezultatul, după decriptarea de către trustees; până atunci, urna „sigilată”. Votul alb apare separat, la final. */
export function ResultTab({ election }: { election: Election }) {
  const result = useAsync(() => (election.status === 'tallied' ? api.getResult(election.id) : Promise.resolve(null)), [election.id, election.status])

  if (election.status === 'cancelled') {
    return (
      <section className="section">
        <Sealed title="Scrutinul a fost anulat">
          Buletinele nu se decriptează și nu există rezultat. Registrul rămâne public, ca oricine să vadă ce s-a anulat.
        </Sealed>
      </section>
    )
  }
  if (election.status !== 'tallied') {
    const trustees = thresholdLabel(election.threshold, election.trustees.length)
    return (
      <section className="section">
        <Sealed title={election.status === 'closed' ? 'Votul s-a închis: urmează decriptarea totalului' : 'Urna e sigilată până la închidere'}>
          {election.status === 'closed'
            ? `Voturile criptate s-au adunat într-un singur total, tot criptat. Rezultatul apare când îl decriptează ${trustees}; niciun vot nu se decriptează separat.`
            : `Până la închidere, voturile stau criptate pe registru și nimeni nu le poate citi, nici comisia. După închidere, totalul se decriptează de către ${trustees}.`}
        </Sealed>
      </section>
    )
  }
  if (result.error) return <ErrorBox error={result.error} onRetry={result.reload} />
  if (!result.data) return <Loading />

  const r = result.data
  const groups = contestGroups(election)

  return (
    <section className="section">
      <div className="result-summary">
        <p>
          <strong>{plural(r.totalBallots, 'buletin numărat', 'buletine numărate')}</strong>
          <span className="muted">{election.allowRevote ? ', ultimul vot al fiecărui alegător' : ''}</span>
        </p>
        <p className="muted small">Publicat pe {formatDateTime(r.publishedAt)}</p>
      </div>
      {groups.map((g) => (
        <div key={g.contest.id}>
          {groups.length > 1 && <h3 className="mt">{g.contest.title}</h3>}
          <ContestResult rows={g.candidates.map((c) => ({ c, votes: r.counts.find((x) => x.candidateId === c.id)?.votes ?? 0 }))} total={r.totalBallots} />
        </div>
      ))}
      <p className="hint mt">
        Totalurile vin din adunarea criptotextelor de pe registru (proprietatea homomorfă), decriptată împreună de trustees. Niciun vot n-a fost decriptat
        separat. Tab-ul „Verificare publică” reface tot calculul în browserul tău.
      </p>
    </section>
  )
}

function Sealed({ title, children }: { title: string; children: string }) {
  return (
    <div className="sealed">
      <span className="sealed-icon">
        <Icon name="lock" size={26} strokeWidth={1.8} />
      </span>
      <div>
        <h3>{title}</h3>
        <p>{children}</p>
      </div>
    </div>
  )
}

/** Barele unui scrutin de pe buletin, cel mai votat primul; votul alb separat, la final. */
function ContestResult({ rows, total }: { rows: { c: Election['candidates'][number]; votes: number }[]; total: number }) {
  const candidates = rows.filter((x) => x.c.kind === 'candidate').sort((a, b) => b.votes - a.votes)
  const blank = rows.find((x) => x.c.kind === 'blank')
  const max = Math.max(1, ...candidates.map((x) => x.votes))
  const top = candidates[0]?.votes ?? 0
  return (
    <div className="results">
      {candidates.map(({ c, votes }) => (
        <div key={c.id} className="result-row">
          <div className="result-name">
            <strong>{c.name}</strong>
            <span className="muted small">{c.description}</span>
          </div>
          <div className="result-bar" aria-hidden="true">
            <div className={`result-fill${votes === top && top > 0 ? ' result-lead' : ''}`} style={{ width: `${(votes / max) * 100}%` }} />
          </div>
          <div className="result-num">
            <strong>{votes}</strong>
            <span className="muted small">{percent(votes, total)}</span>
          </div>
        </div>
      ))}
      {blank && (
        <div className="result-row result-blank">
          <div className="result-name">
            <strong>{candidateLabel(blank.c)}</strong>
            <span className="muted small">niciun candidat ales</span>
          </div>
          <div />
          <div className="result-num">
            <strong>{blank.votes}</strong>
            <span className="muted small">{percent(blank.votes, total)}</span>
          </div>
        </div>
      )}
    </div>
  )
}
