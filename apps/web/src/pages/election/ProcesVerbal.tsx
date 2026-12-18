// Procesul-verbal al unui scrutin: un document de tipărit (sau salvat ca PDF din browser) cu tot ce e
// public: parametrii, participarea, rezultatul, hash-ul board-ului și, la cerere, verificarea publică
// rulată chiar acum, în browser. Nu conține nimic ce nu se poate citi deja de pe site sau din API.

import { useState } from 'react'
import { useParams } from 'react-router'
import { verifyElection, type VerificationReport } from '@evoting/crypto'
import {
  ACTIVE_AUTHENTICATION_LABEL,
  api,
  contestGroups,
  quorumLabel,
  quorumState,
  thresholdLabel,
  type BoardHead,
  type ElectionResult,
  type PublicRegistration,
} from '../../api'
import { BackLink, ErrorBox, Loading } from '../../components/ui'
import { usePageTitle } from '../../lib/usePageTitle'
import { candidateLabel, decimal, formatFullDateTime, percent, plural, statusLabel } from '../../lib/format'
import { useAsync } from '../../lib/useAsync'
import { browserThreads, createBrowserWork, workersAvailable } from '../../lib/verify-workers'

interface Extra {
  registrations: PublicRegistration[]
  head: BoardHead
  result: ElectionResult | null
}

/**
 * Verdictul verificării, pe un rând. Cât timp votul e deschis (sau dacă scrutinul a fost anulat), agregatul și decriptarea
 * nu se pot verifica: atunci nu scrie „toate verificările trec”, ci că trece tot ce se poate verifica acum.
 */
function verdict(report: VerificationReport) {
  const passed = report.steps.filter((s) => s.status === 'ok').length
  const skipped = report.steps.filter((s) => s.status === 'skipped').length
  // rezultatul nepublicat încă: pasul decriptării sărit (marca de timp poate lipsi și după rezultat)
  const pending = report.steps.find((s) => s.id === 'decryption')?.status === 'skipped'
  const counts = `${passed} ${passed === 1 ? 'pas trecut' : 'pași trecuți'} din ${report.steps.length}${skipped ? `; ${skipped} ${skipped === 1 ? 'sărit' : 'săriți'}` : ''}, ${plural(report.ballots, 'buletin', 'buletine')}`
  if (!report.ok) return `VERIFICAREA A PICAT (${counts})`
  return `${pending ? 'Tot ce se poate verifica acum trece' : 'Toate verificările trec'} (${counts})`
}

/** Marca de timp, din pasul ei al verificării publice (pachetul de audit se descarcă doar la verificare). */
function timestampLine(report: VerificationReport | undefined): string {
  if (!report) return 'Se verifică împreună cu registrul: butonul „Rulează verificarea publică” de mai sus.'
  const step = report.steps.find((s) => s.id === 'timestamp')
  if (!step) return '—'
  if (step.status === 'fail') return `Nu trece: ${step.failures.map((f) => f.message).join('; ')}`
  return step.details.join(' ') || (step.status === 'skipped' ? 'Fără marcă de timp.' : 'Verificată.')
}

export function ProcesVerbal() {
  const { id = '' } = useParams()
  const election = useAsync(() => api.getElection(id), [id])
  usePageTitle(election.data ? `Proces-verbal: ${election.data.title}` : 'Proces-verbal')
  const extra = useAsync<Extra>(async () => {
    const e = await api.getElection(id)
    const [registrations, head, result] = await Promise.all([
      api.getRegistrations(id),
      api.getBoardHead(id),
      e.status === 'tallied' ? api.getResult(id) : Promise.resolve(null),
    ])
    return { registrations, head, result }
  }, [id])
  const [verification, setVerification] = useState<{ report: VerificationReport; at: string; seconds: number; threads: number }>()
  const [verifying, setVerifying] = useState(false)
  // ora documentului: fixată la deschidere, nu recalculată la fiecare afișare
  const [generatedAt] = useState(() => new Date().toISOString())
  const [verifyError, setVerifyError] = useState<string>()

  const verify = async () => {
    setVerifying(true)
    setVerifyError(undefined)
    const work = workersAvailable && browserThreads() > 1 ? createBrowserWork() : undefined
    const started = performance.now()
    try {
      const b = await api.getAuditBundle(id)
      const timestamp = b.timestamp ? (await import('@evoting/api/timestamp')).createTimestampVerifier() : undefined
      const report = await verifyElection(b, { work, yieldEvery: 8, timestamp })
      setVerification({ report, at: new Date().toISOString(), seconds: (performance.now() - started) / 1000, threads: work?.threads ?? 1 })
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : String(err))
    } finally {
      await work?.close()
      setVerifying(false)
    }
  }

  if ((election.loading && !election.data) || (extra.loading && !extra.data)) return <Loading />
  if (election.error) return <ErrorBox error={election.error} onRetry={election.reload} />
  if (extra.error) return <ErrorBox error={extra.error} onRetry={extra.reload} />
  const e = election.data!
  const { registrations, head, result } = extra.data!
  // înregistrații și împărțirea lor pe metode vin din aceeași listă, deci se adună mereu corect
  const registered = registrations.length
  const nfc = registrations.filter((r) => r.method === 'nfc').length
  const quorum = quorumState(e)
  const votesOf = (id: string) => result?.counts.find((x) => x.candidateId === id)?.votes ?? 0
  const groups = contestGroups(e)

  return (
    <article className="pv">
      <div className="row space-between no-print">
        <BackLink to={`/scrutin/${e.id}`}>Pagina scrutinului</BackLink>
        <div className="row gap-s">
          <button type="button" className="btn" onClick={verify} disabled={verifying}>
            {verifying ? 'Se verifică…' : verification ? 'Verifică din nou' : 'Rulează verificarea publică'}
          </button>
          <button type="button" className="btn btn-primary" onClick={() => window.print()}>
            Tipărește / salvează PDF
          </button>
        </div>
      </div>

      <header className="pv-head">
        <p className="pv-kicker">Proces-verbal al scrutinului electronic</p>
        <h1>{e.title}</h1>
        <p className="muted small mono">{e.id}</p>
      </header>

      <section className="pv-section">
        <h2>1. Date generale</h2>
        <table className="table pv-table pv-kv">
          <tbody>
            <tr>
              <th>Starea</th>
              <td>{statusLabel[e.status]}</td>
            </tr>
            {e.cancellation && (
              <tr>
                <th>Anularea</th>
                <td>
                  {formatFullDateTime(e.cancellation.at)}. Motivul: {e.cancellation.reason}
                </td>
              </tr>
            )}
            <tr>
              <th>Intervalul de vot</th>
              <td>
                {formatFullDateTime(e.opensAt)} – {formatFullDateTime(e.closesAt)}
              </td>
            </tr>
            <tr>
              <th>Înregistrarea alegătorilor</th>
              <td>
                {e.requireNfc
                  ? `doar cu cartea electronică (NFC); Active Authentication: ${ACTIVE_AUTHENTICATION_LABEL[e.activeAuthentication].toLowerCase()}`
                  : 'scanarea buletinului (OCR) sau cartea electronică (NFC)'}
              </td>
            </tr>
            {groups.map((g) => (
              <tr key={g.contest.id}>
                <th>{groups.length > 1 ? `Opțiuni: ${g.contest.title}` : 'Opțiuni de vot'}</th>
                <td>{g.candidates.map((c) => candidateLabel(c)).join(', ')}</td>
              </tr>
            ))}
            <tr>
              <th>Politica de vot</th>
              <td>{e.allowRevote ? 'ultimul vot contează (revot permis)' : 'un singur vot per alegător'}</td>
            </tr>
            <tr>
              <th>Trustees</th>
              <td>
                {e.trustees.map((t) => t.name).join(', ')} ({plural(e.trustees.length, 'parte', 'părți')} de cheie; decriptarea cere{' '}
                {thresholdLabel(e.threshold, e.trustees.length)})
              </td>
            </tr>
            <tr>
              <th>Autoritatea de înregistrare</th>
              <td className="mono wrap">{e.registrarPublicKey ?? 'fără autoritate separată'}</td>
            </tr>
            <tr>
              <th>Cheia publică a scrutinului</th>
              <td className="mono wrap">{e.publicKey ?? 'încă negenerată'}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="pv-section">
        <h2>2. Participarea</h2>
        <table className="table pv-table pv-kv">
          <tbody>
            <tr>
              <th>Alegători eligibili</th>
              <td className="num">{e.stats.eligible}</td>
            </tr>
            <tr>
              <th>Alegători înregistrați</th>
              <td className="num">
                {registered} ({nfc} prin NFC, {registered - nfc} prin scanare optică)
              </td>
            </tr>
            <tr>
              <th>Buletine pe registrul public (bulletin board)</th>
              <td className="num">{e.stats.ballots}</td>
            </tr>
            <tr>
              <th>Alegători care au votat</th>
              <td className="num">{e.stats.voters}</td>
            </tr>
            <tr>
              <th>Participare</th>
              <td className="num">{percent(e.stats.voters, e.stats.eligible)}</td>
            </tr>
            <tr>
              <th>{e.quorum.numerator > 0 ? `Cvorum (${quorumLabel(e.quorum)})` : 'Cvorum'}</th>
              <td className="num">{e.quorum.numerator > 0 ? `${quorum.required} (${quorum.reached ? 'atins' : 'neatins'})` : 'fără cvorum'}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="pv-section">
        <h2>3. Rezultatul</h2>
        {result ? (
          <>
            {groups.map((g) => (
              <table className="table pv-table" key={g.contest.id}>
                <thead>
                  <tr>
                    <th>{groups.length > 1 ? g.contest.title : 'Opțiunea'}</th>
                    <th className="num">Voturi</th>
                    <th className="num">Procent</th>
                  </tr>
                </thead>
                <tbody>
                  {g.candidates.map((c) => (
                    <tr key={c.id}>
                      <td>{candidateLabel(c)}</td>
                      <td className="num">{votesOf(c.id)}</td>
                      <td className="num">{percent(votesOf(c.id), result.totalBallots)}</td>
                    </tr>
                  ))}
                  <tr>
                    <th>Total buletine{e.allowRevote ? ' numărate' : ''}</th>
                    <th className="num">{result.totalBallots}</th>
                    <th />
                  </tr>
                </tbody>
              </table>
            ))}
            <p className="hint">
              Publicat la {formatFullDateTime(result.publishedAt)}, din decriptarea agregatului homomorf de către{' '}
              {e.threshold === null
                ? 'toți trustees'
                : `${plural(e.trustees.filter((t) => t.partialDecryptionSubmitted).length, 'trustee', 'trustees')} (pragul: ${e.threshold} din ${e.trustees.length}, combinate prin interpolare Lagrange)`}
              , fiecare cu dovezi Chaum-Pedersen.
            </p>
          </>
        ) : (
          <p className="hint">
            {e.status === 'cancelled'
              ? 'Scrutinul a fost anulat: buletinele nu se decriptează și nu există rezultat.'
              : `Rezultatul nu a fost publicat încă: apare după închiderea votului și decriptarea de către ${thresholdLabel(e.threshold, e.trustees.length)}.`}
          </p>
        )}
      </section>

      <section className="pv-section">
        <h2>4. Integritatea</h2>
        <table className="table pv-table pv-kv">
          <tbody>
            <tr>
              <th>Ultima intrare din registru</th>
              <td className="mono wrap">
                {head.seq}:{head.hash}
              </td>
            </tr>
            <tr>
              <th>Marca de timp de la închidere (RFC 3161)</th>
              <td>{timestampLine(verification?.report)}</td>
            </tr>
            {e.purgedAt && (
              <tr>
                <th>Datele personale</th>
                <td>
                  Șterse definitiv la {formatFullDateTime(e.purgedAt)}: lista alegătorilor eligibili și legătura dintre persoane și credentiale. Registrul,
                  rezultatul și jurnalul de audit rămân publice și verificabile.
                </td>
              </tr>
            )}
            <tr>
              <th>Verificarea publică</th>
              <td>
                {verification
                  ? `${verdict(verification.report)}, rulată în browser la ${formatFullDateTime(verification.at)}, în ${decimal(verification.seconds)} s, ${verification.threads === 1 ? 'pe un fir' : `pe ${verification.threads} fire`}.`
                  : 'Nerulată în acest document. Oricine o poate rula: butonul de mai sus, tab-ul „Verificare publică” sau comanda npx evoting-verify.'}
              </td>
            </tr>
          </tbody>
        </table>
        {verifyError && (
          <div role="alert" className="alert alert-bad no-print">
            {verifyError}
          </div>
        )}
        {verification && !verification.report.ok && (
          <ul className="pv-failures">
            {verification.report.steps
              .filter((s) => s.status === 'fail')
              .flatMap((s) => s.failures.slice(0, 5).map((f, i) => <li key={`${s.id}-${i}`}>{`${s.title}, ${f.where}: ${f.message}`}</li>))}
          </ul>
        )}
        <p className="hint">
          Valoarea „poziție:hash” se publică independent (de exemplu pe site-ul facultății). Dacă istoria registrului ar fi rescrisă ulterior, verificatorul,
          primind această valoare, ar semnala diferența.
        </p>
      </section>

      <section className="pv-section pv-signatures">
        <h2>5. Semnăturile comisiei</h2>
        <div className="pv-sign">
          <span>Președinte: ______________________</span>
          <span>Membru: ______________________</span>
          <span>Membru: ______________________</span>
        </div>
      </section>

      <p className="muted small">Document generat la {formatFullDateTime(generatedAt)}, din datele publice ale scrutinului.</p>
    </article>
  )
}
