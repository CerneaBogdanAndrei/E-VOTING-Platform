// Pagina de start: ideea sistemului într-o frază, ultimele buletine de pe registrul public (lanțul de hash-uri,
// chiar acum) și scrutinele, pe etape: cel deschis mare, apoi cele care urmează și cele încheiate.

import { Link } from 'react-router'
import { api, contestGroups, type Election, type ElectionResult } from '../api'
import { ErrorBox, Fingerprint, Loading, StatusBadge, TurnoutMeter } from '../components/ui'
import { candidateLabel, formatDateTime, formatDuration, formatInterval, intervalPhase, plural, shortHash } from '../lib/format'
import { usePageTitle } from '../lib/usePageTitle'
import { useAsync } from '../lib/useAsync'

interface HomeData {
  elections: Election[]
  results: Map<string, ElectionResult>
}

/** „începe peste 3 zile”, „se închide peste 2 ore”. */
function phaseText(e: Election) {
  if (e.status !== 'open' && e.status !== 'draft') return null
  const { phase, remainingMs } = intervalPhase(e.opensAt, e.closesAt)
  if (phase === 'before') return `Începe peste ${formatDuration(remainingMs)}.`
  if (phase === 'during') return e.status === 'open' ? `Se închide peste ${formatDuration(remainingMs)}.` : null
  return null
}

/** Ce se poate alege, scris pe scurt: „3 candidați și vot alb”, „2 scrutine pe același buletin”. */
function ballotText(e: Election) {
  const groups = contestGroups(e)
  if (groups.length > 1) return `${plural(groups.length, 'scrutin', 'scrutine')} pe același buletin`
  const n = e.candidates.filter((c) => c.kind === 'candidate').length
  return `${plural(n, 'candidat', 'candidați')}${e.candidates.some((c) => c.kind === 'blank') ? ' și vot alb' : ''}`
}

/** Cine a ieșit primul (la un singur scrutin pe buletin); la egalitate, toți cei de pe primul loc. */
function leaderText(e: Election, r: ElectionResult | undefined) {
  if (!r) return null
  const groups = contestGroups(e)
  if (groups.length > 1) return `Rezultat pe ${plural(groups.length, 'scrutin', 'scrutine')}`
  const rows = groups[0].candidates.filter((c) => c.kind === 'candidate').map((c) => ({ c, votes: r.counts.find((x) => x.candidateId === c.id)?.votes ?? 0 }))
  const top = Math.max(0, ...rows.map((x) => x.votes))
  if (top === 0) return null
  const first = rows.filter((x) => x.votes === top)
  return first.length === 1 ? `Cel mai votat: ${candidateLabel(first[0].c)}` : `Egalitate: ${first.map((x) => candidateLabel(x.c)).join(', ')}`
}

export function Home() {
  usePageTitle(undefined)
  const { data, error, loading, reload } = useAsync<HomeData>(async () => {
    const elections = await api.listElections()
    const tallied = elections.filter((e) => e.status === 'tallied')
    const results = await Promise.all(tallied.map((e) => api.getResult(e.id).catch(() => null)))
    return { elections, results: new Map(results.filter((r): r is ElectionResult => !!r).map((r) => [r.electionId, r])) }
  }, [])

  const elections = data?.elections ?? []
  const open = elections.filter((e) => e.status === 'open')
  const upcoming = elections.filter((e) => e.status === 'draft')
  const finished = elections.filter((e) => e.status === 'closed' || e.status === 'tallied' || e.status === 'cancelled')
  // banda din dreapta: registrul scrutinului deschis sau, dacă nu e niciunul, al celui cu cele mai multe buletine
  const tapeElection =
    open.find((e) => e.stats.ballots > 0) ?? [...elections].filter((e) => e.stats.ballots > 0).sort((a, b) => b.stats.ballots - a.stats.ballots)[0]

  return (
    <>
      <section className="hero">
        <div>
          <h1 className="hero-title">
            Votul tău e secret.
            <br />
            Numărătoarea e publică.
          </h1>
          <p className="hero-lead">
            Votezi din aplicația de telefon, iar votul pleacă de pe telefon deja criptat. Aici apare fiecare buletin, pe un registru public, și oricine poate
            verifica singur că rezultatul s-a calculat corect, fără să afle cine cu cine a votat.
          </p>
          <div className="row gap-s">
            {open[0] && (
              <Link to={`/scrutin/${open[0].id}`} className="btn btn-primary btn-lg">
                Vezi scrutinul deschis
              </Link>
            )}
            <Link to="/despre" className={`btn btn-lg${open[0] ? '' : ' btn-primary'}`}>
              Cum funcționează
            </Link>
          </div>
        </div>
        {tapeElection && <RegistryTape election={tapeElection} />}
      </section>

      {loading && !data && <Loading />}
      {error && <ErrorBox error={error} onRetry={reload} />}
      {data && elections.length === 0 && (
        <div className="state mt">
          <span className="state-title">Niciun scrutin încă</span>
          Comisia creează scrutinele din panoul ei. Când unul se deschide, apare aici, cu registrul lui public.
        </div>
      )}

      {open.length > 0 && (
        <>
          <h2 className="section-title">
            Se votează acum <span className="count">{open.length}</span>
          </h2>
          <div className="election-rows">
            {open.map((e) => (
              <OpenElection key={e.id} election={e} />
            ))}
          </div>
        </>
      )}

      <div className="groups">
        {upcoming.length > 0 && (
          <section>
            <h2 className="section-title">
              Urmează <span className="count">{upcoming.length}</span>
            </h2>
            <div className="election-rows">
              {upcoming.map((e) => (
                <ElectionRow key={e.id} election={e} summary={phaseText(e) ?? formatInterval(e.opensAt, e.closesAt)} detail={ballotText(e)} />
              ))}
            </div>
          </section>
        )}
        {finished.length > 0 && (
          <section>
            <h2 className="section-title">
              Încheiate <span className="count">{finished.length}</span>
            </h2>
            <div className="election-rows">
              {finished.map((e) => (
                <ElectionRow
                  key={e.id}
                  election={e}
                  summary={leaderText(e, data?.results.get(e.id)) ?? (e.status === 'cancelled' ? 'Anulat de comisie' : 'Se numără')}
                  detail={`${plural(e.stats.ballots, 'buletin', 'buletine')}, din ${e.stats.eligible} eligibili`}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  )
}

/** Scrutinul deschis: foaia mare, cu participarea și drumul spre registru și verificare. */
function OpenElection({ election: e }: { election: Election }) {
  const phase = phaseText(e)
  return (
    <article className="card election-open">
      <div>
        <div className="row gap-s">
          <StatusBadge status={e.status} />
          <span className="muted small">{formatInterval(e.opensAt, e.closesAt)}</span>
        </div>
        <h3>
          <Link to={`/scrutin/${e.id}`}>{e.title}</Link>
        </h3>
        {phase && <p className="countdown">{phase}</p>}
        <p className="election-meta">
          {ballotText(e)}. {e.requireNfc ? 'Înregistrarea se face doar cu cartea electronică (NFC).' : 'Te înregistrezi cu buletinul, din aplicație.'}
        </p>
        <div className="election-actions">
          <Link to={`/scrutin/${e.id}`} className="btn btn-primary">
            Registrul și verificarea
          </Link>
          <Link to={`/scrutin/${e.id}/proces-verbal`} className="btn">
            Proces-verbal
          </Link>
        </div>
      </div>
      <TurnoutMeter election={e} />
    </article>
  )
}

function ElectionRow({ election: e, summary, detail }: { election: Election; summary: string; detail: string }) {
  return (
    <Link to={`/scrutin/${e.id}`} className="election-row">
      <div>
        <div className="row gap-s">
          <StatusBadge status={e.status} />
          <span className="muted small">{formatInterval(e.opensAt, e.closesAt)}</span>
        </div>
        <h3>{e.title}</h3>
      </div>
      <div className="summary">
        <strong>{summary}</strong>
        {detail}
      </div>
    </Link>
  )
}

/**
 * Ultimele intrări ale registrului, desenate ca rola de hârtie a unei case de marcat (ca bonul din aplicație):
 * fiecare intrare conține hash-ul celei de dinainte, iar amprentele de culoare arată lanțul dintr-o privire,
 * pentru că „leagă de” are culorile buletinului de dedesubt.
 */
function RegistryTape({ election }: { election: Election }) {
  const board = useAsync(() => api.getBoardPage(election.id, 1, 4), [election.id, election.stats.ballots])
  if (!board.data || board.data.total === 0) return null
  return (
    <div className="tape-roll">
      <aside className="tape" aria-label="Ultimele buletine de pe registrul public">
        <div className="tape-top">
          <div className="tape-head">
            <h2>Ultimele buletine primite</h2>
            <span className="muted small">{plural(board.data.total, 'buletin', 'buletine')}</span>
          </div>
          <p className="tape-sub">{election.title}</p>
        </div>
        <ol className="tape-list">
          {board.data.entries.map((b) => (
            <li key={b.seq} className="tape-entry">
              <span className="tape-seq" aria-label={`Buletinul ${b.seq}`}>
                {b.seq}
              </span>
              <span className="tape-code" title={b.hash}>
                <Fingerprint hash={b.hash} />
                {shortHash(b.hash, 10, 8)}
              </span>
              <span className="tape-prev">
                leagă de <Fingerprint hash={b.prevHash} />
                <span title={b.prevHash}>{shortHash(b.prevHash, 8, 6)}</span>
              </span>
              <span className="tape-time">{formatDateTime(b.receivedAt)}</span>
            </li>
          ))}
        </ol>
        <Link to={`/scrutin/${election.id}?tab=registru`} className="tape-foot">
          Tot registrul și verificarea lui
        </Link>
      </aside>
    </div>
  )
}
