import { useState } from 'react'
import { api, type Election } from '../../../api'
import { formatFullDateTime, plural } from '../../../lib/format'

/**
 * GDPR, limitarea stocării: după rezultat (sau anulare) și după perioada de contestații, comisia șterge definitiv
 * lista de eligibili și legătura dintre persoane și credentiale. Registrul, dovezile, rezultatul, jurnalul și marca
 * de timp rămân, deci verificarea publică dă același rezultat. Confirmarea e dublă: ID-ul scrutinului scris de mână
 * și bifa „înțeleg că e definitiv”.
 */
export function IdentityPurge({ election, dualControl, onPurged }: { election: Election; dualControl: boolean; onPurged: () => void }) {
  const [typed, setTyped] = useState('')
  const [understood, setUnderstood] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [done, setDone] = useState<string>()
  // ora la deschiderea paginii (ștergerea se poate face de la o dată; serverul verifică oricum din nou)
  const [now] = useState(() => Date.now())

  if (election.purgedAt) {
    return (
      <div className="card">
        <h3>Datele personale</h3>
        <p className="hint">
          Șterse definitiv la {formatFullDateTime(election.purgedAt)}: lista celor {plural(election.stats.eligible, 'eligibil', 'eligibili')} și legătura dintre
          persoane și credentiale. Registrul, rezultatul și jurnalul rămân publice și verificabile.
        </p>
        {done && <div className="alert alert-ok mt-s">{done}</div>}
      </div>
    )
  }

  const available = election.purgeAvailableAt ? new Date(election.purgeAvailableAt) : null
  const open = available !== null && available.getTime() <= now

  const purge = async () => {
    setBusy(true)
    setError(undefined)
    try {
      if (dualControl) {
        await api.requestAction(election.id, { action: 'purge', confirm: typed.trim() })
        setDone('Cererea de ștergere a fost trimisă. Datele se șterg când o aprobă alt membru al comisiei.')
      } else {
        await api.purgeIdentityData(election.id, typed.trim())
        setDone('Datele personale au fost șterse. Verificarea publică trece în continuare.')
      }
      onPurged()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="card">
      <h3>Datele personale (GDPR)</h3>
      <p className="hint">
        După perioada de contestații, datele personale nu mai au ce căuta pe server. Ștergerea scoate lista de eligibili (amprentele CNP) și legătura dintre
        persoane și credentiale; registrul, dovezile, rezultatul, jurnalul și marca de timp rămân, deci oricine poate verifica în continuare. După ștergere,
        „Cine a votat electronic” nu mai poate fi aflat. Ștergerea e definitivă și apare în jurnal.
      </p>
      {!open ? (
        <p className="hint">
          {available ? `Se poate face de la ${formatFullDateTime(available.toISOString())}, după perioada de contestații.` : 'Se poate face după rezultat.'}
        </p>
      ) : (
        <>
          <label className="field">
            <span>
              Ca să confirmi, scrie ID-ul scrutinului: <code className="mono">{election.id}</code>
            </span>
            <input className="input mono" value={typed} onChange={(ev) => setTyped(ev.target.value)} autoComplete="off" spellCheck={false} />
          </label>
          <label className="row gap-s mt-s">
            <input type="checkbox" checked={understood} onChange={(ev) => setUnderstood(ev.target.checked)} />
            <span>Înțeleg că ștergerea e definitivă și nu se mai poate anula.</span>
          </label>
          <div className="row gap-s mt-s">
            <button type="button" className="btn btn-danger" disabled={busy || !understood || typed.trim() !== election.id} onClick={purge}>
              {dualControl ? 'Cere ștergerea definitivă a datelor personale' : 'Șterge definitiv datele personale'}
            </button>
          </div>
        </>
      )}
      {done && (
        <div className="alert alert-ok mt-s" role="status">
          {done}
        </div>
      )}
      {error && (
        <div role="alert" className="alert alert-bad mt-s">
          {error}
        </div>
      )}
    </div>
  )
}
