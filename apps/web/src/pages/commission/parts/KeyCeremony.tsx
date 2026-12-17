import { useState } from 'react'
import { api, runKeyCeremony, server, type CeremonyStep, type Election, type TrusteeToken } from '../../../api'

const STEP_LABEL: Record<CeremonyStep, string> = {
  chei: 'Generez cheile',
  angajamente: 'Public angajamentele cheilor',
  dezvaluiri: 'Trimit cheile publice',
  parti: 'Trimit părțile cheii (t-din-n)',
  confirmari: 'Confirm părțile primite',
  pachet: 'Criptez pachetul cu cheile',
}

/**
 * Modul rapid: toți trustees deodată, din browser, fără nicio comandă. Cheile se generează aici (serverul nu le vede
 * niciodată), se trimit angajamentele, apoi cheile publice (și, la t-din-n, părțile), iar cheile secrete, cu
 * token-urile, se descarcă într-un singur fișier criptat cu parola dată. Cine are fișierul și parola are toate
 * cheile, deci poate decripta orice buletin: e potrivit când comisia își asumă asta (demonstrații, alegeri mici).
 * Ceremonia distribuită (fiecare trustee pe calculatorul lui, cu CLI-ul) rămâne pentru separarea reală.
 */
export function KeyCeremony({ election, tokens, onDone }: { election: Election; tokens: TrusteeToken[]; onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<string>()
  const [error, setError] = useState<string>()
  const [done, setDone] = useState(false)

  const started = election.trustees.some((t) => t.publicKeyShare || t.keyCommitment)
  const problem =
    password.length > 0 && password.length < 10 ? 'Parola are cel puțin 10 caractere.' : repeat && password !== repeat ? 'Parolele nu coincid.' : null

  const run = async () => {
    setBusy(true)
    setError(undefined)
    try {
      const apiUrl = server.kind === 'remote' ? server.url : 'integrat'
      const { bundle } = await runKeyCeremony(api, election, tokens, {
        password,
        apiUrl,
        onStep: (step, k, total) => setProgress(`${STEP_LABEL[step]} (${Math.min(k + 1, total)} din ${total})…`),
      })
      const url = URL.createObjectURL(new Blob([JSON.stringify(bundle, null, 2) + '\n'], { type: 'application/json' }))
      const a = document.createElement('a')
      a.href = url
      a.download = `${election.id}-chei-trustees.json`
      a.click()
      URL.revokeObjectURL(url)
      setDone(true)
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
      setProgress(undefined)
    }
  }

  if (done) {
    return (
      <div className="alert alert-ok mt-s" role="status">
        Cheile au fost generate și trimise; fișierul cu cheile tuturor trustees, criptat cu parola ta, s-a descărcat. Păstrează-l, cu parola, până la numărare:
        la închiderea votului îl încarci la „Decriptare automată”.
      </div>
    )
  }
  if (started) return null

  return (
    <details className="mt-s">
      <summary>Mod rapid: generează automat cheile tuturor trustees (fără comenzi)</summary>
      <p className="hint">
        Browserul generează cheile tuturor trustees, publică angajamentele, apoi cheile publice; serverul nu vede nicio cheie secretă. Cheile secrete și
        token-urile se descarcă într-un fișier criptat cu parola de mai jos (scrypt și AES-256-GCM). Atenție: cine are fișierul și parola poate decripta orice
        buletin, deci separarea dintre trustees dispare. Pentru alegeri unde contează, fiecare trustee își generează cheia cu comanda de mai sus, pe
        calculatorul lui.
      </p>
      <div className="grid-2">
        <label className="field">
          <span>Parola fișierului de chei</span>
          <input className="input" type="password" autoComplete="new-password" value={password} onChange={(ev) => setPassword(ev.target.value)} />
        </label>
        <label className="field">
          <span>Repetă parola</span>
          <input className="input" type="password" autoComplete="new-password" value={repeat} onChange={(ev) => setRepeat(ev.target.value)} />
        </label>
      </div>
      {problem && <p className="hint">{problem}</p>}
      <div className="row gap-s mt-s">
        <button type="button" className="btn btn-primary" disabled={busy || !!problem || password.length < 10 || password !== repeat} onClick={run}>
          Generează cheile și descarcă fișierul
        </button>
        {progress && <span className="hint">{progress}</span>}
      </div>
      {error && (
        <div role="alert" className="alert alert-bad mt-s">
          {error}
        </div>
      )}
    </details>
  )
}
