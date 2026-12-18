import { useState } from 'react'
import { STEP_TITLES, verifyElection, type StepId, type VerificationReport } from '@evoting/crypto'
import { api, server, type Election } from '../../../api'
import { Icon, Stamp } from '../../../components/ui'
import { decimal, formatDateTime, plural } from '../../../lib/format'
import { browserThreads, createBrowserWork, workersAvailable } from '../../../lib/verify-workers'

const THREADS = browserThreads()

/** Verificatorul public rulează în browser, cu aceeași bibliotecă ca serverul și aplicația. */
export function VerificationTab({ election }: { election: Election }) {
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState<{ step: StepId; done: number; total: number }>()
  const [report, setReport] = useState<VerificationReport>()
  const [error, setError] = useState<string>()
  const [head, setHead] = useState('')
  const [elapsed, setElapsed] = useState(0)
  // semnăturile și dovezile ZK se pot verifica pe toate nucleele (Web Workers); bifa permite compararea cu un singur fir
  const [parallel, setParallel] = useState(workersAvailable && THREADS > 1)
  const [usedThreads, setUsedThreads] = useState(1)
  const [finishedAt, setFinishedAt] = useState<string>()

  const run = async () => {
    setReport(undefined)
    setError(undefined)
    // valoarea publicată se verifică înainte de descărcare: o greșeală de scriere nu costă o descărcare întreagă
    const m = /^(\d+):([0-9a-fA-F]{64})$/.exec(head.trim())
    if (head.trim() && !m) return setError('Hash-ul publicat se scrie ca poziție:hash, de exemplu 12:3fa9… (64 de caractere hex după două puncte).')
    setRunning(true)
    const t = performance.now()
    const work = parallel ? createBrowserWork(THREADS) : undefined
    try {
      const b = await api.getAuditBundle(election.id)
      setUsedThreads(work?.threads ?? 1)
      // verificarea mărcii de timp (pkijs) se încarcă doar când e nevoie de ea
      const timestamp = b.timestamp ? (await import('@evoting/api/timestamp')).createTimestampVerifier() : undefined
      const r = await verifyElection(b, {
        timestamp,
        publishedHead: m ? { seq: Number(m[1]), hash: m[2] } : undefined,
        onProgress: (step, done, total) => setProgress({ step, done, total }),
        yieldEvery: 4,
        work,
      })
      setReport(r)
      setFinishedAt(new Date().toISOString())
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      await work?.close()
      setElapsed(performance.now() - t)
      setRunning(false)
      setProgress(undefined)
    }
  }

  // rezultatul nepublicat încă (pasul decriptării sărit); marca de timp lipsă nu schimbă verdictul
  const partial = report?.steps.find((s) => s.id === 'decryption')?.status === 'skipped'

  const download = async () => {
    setError(undefined)
    try {
      const b = await api.getAuditBundle(election.id)
      const url = URL.createObjectURL(new Blob([JSON.stringify(b)], { type: 'application/json' }))
      const a = document.createElement('a')
      a.href = url
      a.download = `${election.id}-audit.json`
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <section className="section">
      <p className="hint">
        Verificatorul rulează în browserul tău, cu aceeași bibliotecă folosită de server și de aplicație. Descarcă registrul și reface fiecare pas: cheile,
        lanțul de hash-uri, semnăturile, dovezile zero-knowledge, agregatul și decriptarea. Nu ai nevoie de niciun drept special.
      </p>
      <div className="verify-actions">
        <button type="button" className="btn btn-primary btn-lg" onClick={run} disabled={running}>
          {running ? 'Se verifică…' : report ? 'Verifică din nou' : 'Verifică tot'}
        </button>
        <button type="button" className="btn btn-lg" onClick={download}>
          <Icon name="download" /> Descarcă datele (JSON)
        </button>
      </div>
      <div className="verify-options">
        <label className="field">
          <span>Hash publicat independent (opțional)</span>
          <input
            className="input mono"
            placeholder="ca SEQ:HASH, de exemplu de pe site-ul facultății"
            value={head}
            onChange={(ev) => setHead(ev.target.value)}
            spellCheck={false}
          />
        </label>
        {workersAvailable && THREADS > 1 && (
          <label className="check">
            <input type="checkbox" checked={parallel} disabled={running} onChange={(ev) => setParallel(ev.target.checked)} />
            <span>În paralel, pe {THREADS} fire (Web Workers): semnăturile și dovezile buletinelor se împart între nucleele procesorului.</span>
          </label>
        )}
      </div>
      {progress && (
        <div className="progress" role="status">
          <div className="progress-label">
            {STEP_TITLES[progress.step]}: {progress.done}/{progress.total}
          </div>
          <div className="progress-bar">
            <div className="progress-fill" style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }} />
          </div>
        </div>
      )}
      {error && (
        <div role="alert" className="alert alert-bad mt-s">
          {error}
        </div>
      )}
      {report && (
        <>
          {report.ok ? (
            <div className="verdict" role="alert">
              <div className="verdict-text">
                {/* cât timp votul e deschis (sau dacă scrutinul a fost anulat) nu există rezultat: se verifică doar ce s-a publicat */}
                <h3>{partial ? 'Registrul e corect, până acum' : 'Rezultatul e corect, matematic'}</h3>
                <p>
                  {partial ? 'Tot ce se poate verifica acum trece' : 'Toate verificările trec'} ({plural(report.ballots, 'buletin', 'buletine')},{' '}
                  {decimal(elapsed / 1000)} s, {usedThreads === 1 ? 'pe un fir' : `pe ${usedThreads} fire`}).
                  {partial &&
                    (election.status === 'cancelled'
                      ? ' Scrutinul a fost anulat, deci nu are rezultat.'
                      : ' Agregatul și rezultatul se verifică după numărare, când sunt publicate.')}
                </p>
              </div>
              <Stamp word="VERIFICAT" caption={finishedAt ? formatDateTime(finishedAt) : undefined} />
            </div>
          ) : (
            <div role="alert" className="alert alert-bad mt">
              Verificarea a picat: rezultatul nu este de încredere. Detaliile arată exact unde.
            </div>
          )}
          <ol className="report">
            {report.steps.map((st) => (
              <li key={st.id} className={`report-step report-${st.status}`}>
                <span className="report-icon">
                  <Icon name={st.status === 'ok' ? 'check' : st.status === 'fail' ? 'cross' : 'dash'} size={16} strokeWidth={2.6} />
                </span>
                <div>
                  <strong>{st.title}</strong>
                  {st.status === 'skipped' && <span className="sr-only"> (sărit)</span>}
                  {st.details.map((d) => (
                    <div key={d} className="muted small">
                      {d}
                    </div>
                  ))}
                  {st.failures.map((f, i) => (
                    <div key={i} className="report-failure small">
                      <strong>{f.where}:</strong> {f.message}
                    </div>
                  ))}
                </div>
              </li>
            ))}
          </ol>
          <p className="head-hash">
            Ultimul hash al registrului: <code>{report.head}</code>
          </p>
        </>
      )}
      {server.kind === 'remote' && (
        <p className="hint mt">
          Din linia de comandă:{' '}
          <code className="mono">
            npx evoting-verify --api {server.url} --election {election.id}
          </code>
          . Cu verificatorul independent, scris în Python doar după specificația protocolului (tools/verifier-python):{' '}
          <code className="mono">
            python -m evoting_verify --api {server.url} --election {election.id}
          </code>
        </p>
      )}
    </section>
  )
}
