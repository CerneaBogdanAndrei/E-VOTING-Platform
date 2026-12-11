import { useState, type ChangeEvent } from 'react'
import { api, type Election, type ElectronicVotersResult } from '../../../api'
import { plural } from '../../../lib/format'

/** Rândurile din fișier, numerotate de la 1, ca liniile din răspunsul serverului. */
const linesOf = (csv: string) => csv.split(/\r?\n/)

/** Fișierul cu cei care au votat electronic: antetul listei (dacă există) și rândurile lor, neschimbate. */
function votedFile(csv: string, votedLines: number[]) {
  const lines = linesOf(csv)
  const header = /^"?cnp"?\s*([,;]|$)/i.test(lines[0]?.trim() ?? '') ? [lines[0]] : []
  return [...header, ...votedLines.map((n) => lines[n - 1])].join('\r\n') + '\r\n'
}

/**
 * Votul electronic e un canal în plus pe lângă votul la secție. După închiderea votului electronic, comisia
 * încarcă lista de la secție (CNP-ul pe prima coloană, restul rândului rămâne în browser) și află cine a votat
 * deja electronic, ca să-l taie de pe listă: nimeni nu votează de două ori. Serverul spune doar dacă a votat.
 */
export function ElectronicVoters({ election }: { election: Election }) {
  const [csv, setCsv] = useState('')
  const [busy, setBusy] = useState(false)
  // rezultatul ține și lista verificată: rândurile se arată din ea, chiar dacă între timp câmpul se schimbă
  const [outcome, setOutcome] = useState<{ csv: string; result: ElectronicVotersResult }>()
  const [error, setError] = useState<string>()

  const readFile = async (ev: ChangeEvent<HTMLInputElement>) => {
    const input = ev.target
    const file = input.files?.[0]
    if (!file) return
    setCsv(await file.text())
    input.value = ''
  }

  const check = async () => {
    setBusy(true)
    setError(undefined)
    try {
      setOutcome({ csv, result: await api.checkElectronicVoters(election.id, csv) })
    } catch (err) {
      setOutcome(undefined)
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const download = () => {
    if (!outcome) return
    const url = URL.createObjectURL(new Blob([votedFile(outcome.csv, outcome.result.votedLines)], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `votat-electronic-${election.id}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const r = outcome?.result
  const lines = outcome ? linesOf(outcome.csv) : []

  return (
    <div className="card">
      <h3>Cine a votat electronic</h3>
      <p className="hint">
        Votul electronic e un canal în plus pe lângă votul la secție. Ca nimeni să nu voteze de două ori, încarci lista de la secție (CSV, cu CNP-ul pe prima
        coloană; numele și restul rândului nu pleacă din browser) și afli cine a votat deja electronic: îl tai de pe lista de la secție. Serverul spune doar
        dacă persoana a votat, niciodată cu cine. Lista se poate cere doar după închiderea votului electronic, iar fiecare verificare apare în jurnal, fără
        CNP-uri.
      </p>
      <textarea
        className="input mono"
        rows={5}
        value={csv}
        onChange={(ev) => setCsv(ev.target.value)}
        placeholder={'cnp;nume\n5040312170018;Popescu Ana\n...'}
        spellCheck={false}
        aria-label="Lista de la secție (CNP-uri)"
      />
      <div className="row gap-s mt-s">
        <label className="btn">
          Alege fișier CSV
          <input type="file" accept=".csv,text/csv,text/plain" onChange={readFile} hidden />
        </label>
        <button type="button" className="btn btn-primary" disabled={busy || !csv.trim()} onClick={check}>
          {busy ? 'Se verifică…' : 'Verifică lista'}
        </button>
      </div>
      {error && (
        <div role="alert" className="alert alert-bad mt-s">
          {error}
        </div>
      )}
      {r && (
        <>
          <div role="status" className={`alert mt-s ${r.invalid.length ? 'alert-warn' : 'alert-ok'}`}>
            <ul className="outcome">
              <li>
                Au votat electronic: {r.voted} din {plural(r.checked, 'persoană verificată', 'persoane verificate')}
              </li>
              {r.invalid.length > 0 && (
                <li>
                  CNP-uri invalide: {r.invalid.length} ({r.invalid.length === 1 ? 'linia' : 'liniile'}{' '}
                  {r.invalid
                    .slice(0, 8)
                    .map((x) => x.line)
                    .join(', ')}
                  {r.invalid.length > 8 ? '…' : ''})
                </li>
              )}
            </ul>
          </div>
          {r.votedLines.length > 0 && (
            <>
              <div className="table-wrap mt-s">
                <table className="table">
                  <caption className="sr-only">Rândurile din lista de la secție ale celor care au votat electronic</caption>
                  <thead>
                    <tr>
                      <th scope="col">Linia</th>
                      <th scope="col">Rândul din listă</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.votedLines.map((n) => (
                      <tr key={n}>
                        <td className="num">{n}</td>
                        <td className="mono">{lines[n - 1]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="row gap-s mt-s">
                <button type="button" className="btn" onClick={download}>
                  Descarcă lista (CSV)
                </button>
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}
