import { useState, type ChangeEvent } from 'react'
import { api, decryptAsTrustee, isKeyBundle, openKeyFile, TrusteeCheckError, type Election, type TrusteeKeyBundle } from '../../../api'

/**
 * Decriptarea automată, cu fișierul de chei din modul rapid: pentru fiecare trustee din fișier, browserul verifică
 * întâi registrul, cheile, jurnalul și marca de timp (ca CLI-ul, ca să nu decripteze orbește), apoi calculează
 * decriptarea parțială și o trimite. Cheile secrete nu pleacă din browser; după ultimul trustee, rezultatul e publicat.
 */
export function AutoDecrypt({ election, onDone }: { election: Election; onDone: () => void }) {
  const [bundle, setBundle] = useState<TrusteeKeyBundle>()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<string>()
  const [error, setError] = useState<string>()

  const readFile = async (ev: ChangeEvent<HTMLInputElement>) => {
    setError(undefined)
    const file = ev.target.files?.[0]
    ev.target.value = ''
    if (!file) return
    try {
      const data = JSON.parse(await file.text())
      if (!isKeyBundle(data)) throw new Error('Fișierul nu e un pachet de chei generat din panou.')
      if (data.electionId !== election.id) throw new Error('Pachetul de chei e pentru alt scrutin.')
      setBundle(data)
    } catch (err) {
      setBundle(undefined)
      setError(err instanceof SyntaxError ? 'Fișierul nu e JSON valid.' : err instanceof Error ? err.message : String(err))
    }
  }

  const run = async () => {
    if (!bundle) return
    setBusy(true)
    setError(undefined)
    try {
      const b = await api.getAuditBundle(election.id)
      const timestamp = b.timestamp ? (await import('@evoting/api/timestamp')).createTimestampVerifier() : undefined
      let current = b.election
      for (const [k, file] of bundle.keys.entries()) {
        if (current.status === 'tallied') break
        if (current.trustees.find((t) => t.id === file.trusteeId)?.partialDecryptionSubmitted) continue
        setProgress(`Trustee ${k + 1} din ${bundle.keys.length}: deschid cheia și verific registrul…`)
        const key = await openKeyFile(file, password)
        if (!key.secret.token) throw new Error('Pachetul nu conține token-ul trustee-ului.')
        current = (await decryptAsTrustee(api, key, key.secret.token, { verify: { timestamp } })).election
      }
      onDone()
    } catch (err) {
      setError(
        err instanceof TrusteeCheckError
          ? `${err.message}. Nu s-a trimis nicio decriptare pentru acest trustee.`
          : err instanceof Error
            ? err.message
            : String(err),
      )
    } finally {
      setBusy(false)
      setProgress(undefined)
    }
  }

  return (
    <div className="card">
      <h3>Decriptare automată</h3>
      <p className="hint">
        Dacă cheile au fost generate în modul rapid, încarcă fișierul cu cheile trustees și parola lui. Pentru fiecare trustee, browserul verifică întâi tot
        registrul, apoi trimite decriptarea parțială; cheile secrete nu pleacă din browser. Trustees care și-au generat cheia singuri decriptează cu{' '}
        <code className="mono">npx evoting-trustee decrypt</code>.
      </p>
      <div className="row gap-s">
        <label className="btn">
          Alege fișierul cu chei
          <input type="file" accept="application/json,.json" hidden onChange={readFile} />
        </label>
        {bundle && (
          <span className="hint">
            {bundle.keys.length} chei, generate la {new Date(bundle.createdAt).toLocaleString('ro-RO')}
          </span>
        )}
      </div>
      {bundle && (
        <>
          <label className="field mt-s">
            <span>Parola fișierului</span>
            <input className="input" type="password" autoComplete="off" value={password} onChange={(ev) => setPassword(ev.target.value)} />
          </label>
          <div className="row gap-s mt-s">
            <button type="button" className="btn btn-primary" disabled={busy || !password} onClick={run}>
              Verifică registrul și decriptează
            </button>
            {progress && <span className="hint">{progress}</span>}
          </div>
        </>
      )}
      {error && (
        <div role="alert" className="alert alert-bad mt-s">
          {error}
        </div>
      )}
    </div>
  )
}
