import { useState } from 'react'
import { auditBallot, type BallotSecrets, type Ciphertext } from '@evoting/crypto'
import { api, ApiError, electionParams, formatAuditCode, normalizeAuditCode, type Election } from '../../../api'
import { candidateLabel } from '../../../lib/format'

type Outcome = { kind: 'ok' | 'bad' | 'warn'; text: string }

/**
 * Provocarea Benaloh: buletinul auditat de pe telefon se verifică independent, în browser. Fie după codul scurt
 * afișat de aplicație (buletinul a fost publicat, ca în Helios), fie din datele de audit lipite de mână.
 */
export function BenalohTab({ election }: { election: Election }) {
  const [code, setCode] = useState('')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState<Outcome>()

  /** Recriptează opțiunea declarată cu r-urile dezvăluite și compară cu criptotextele buletinului. */
  const verify = (ciphertexts: unknown, secrets: unknown): Outcome => {
    const r = auditBallot(electionParams(election), ciphertexts as Ciphertext[], secrets as BallotSecrets)
    if (r.ok) {
      // cu mai multe scrutine pe buletin, câte o opțiune în fiecare
      const names = r.choices.map((p) => {
        const c = election.candidates.find((x) => x.position === p)
        return c ? candidateLabel(c) : String(p)
      })
      return {
        kind: 'ok',
        text: `Buletinul criptează exact ${names.length > 1 ? 'opțiunile declarate' : 'opțiunea declarată'}: ${names.join(', ')}. Aplicația a criptat corect.`,
      }
    }
    // date greșite sau tăiate: nu se pot verifica, dar nu sunt o dovadă împotriva aplicației
    if (r.malformed) return { kind: 'warn', text: `${r.reason}. Verifică dacă datele sunt complete și sunt pentru acest scrutin.` }
    return { kind: 'bad', text: `${r.reason}. Aplicația NU a criptat opțiunea aleasă: raportează comisiei.` }
  }

  const checkCode = async () => {
    if (!election.publicKey) return setOutcome({ kind: 'warn', text: 'Scrutinul nu are încă o cheie publică.' })
    const normalized = normalizeAuditCode(code)
    if (!normalized) return setOutcome({ kind: 'warn', text: 'Codul de audit are 8 caractere, litere și cifre, de exemplu ABCD-EFGH.' })
    setBusy(true)
    setOutcome(undefined)
    try {
      const audited = await api.getAuditedBallot(election.id, normalized)
      const result = verify(audited.ciphertexts, audited.secrets)
      setOutcome({ ...result, text: `Buletinul ${formatAuditCode(audited.code)}: ${result.text}` })
    } catch (err) {
      setOutcome({
        kind: 'warn',
        text:
          err instanceof ApiError && err.status === 404 ? 'Nu există un buletin auditat cu acest cod la acest scrutin.' : String((err as Error).message ?? err),
      })
    } finally {
      setBusy(false)
    }
  }

  const checkPasted = () => {
    if (!election.publicKey) return setOutcome({ kind: 'warn', text: 'Scrutinul nu are încă o cheie publică.' })
    let data: { electionId?: string; ciphertexts?: unknown; secrets?: unknown }
    try {
      data = JSON.parse(text)
    } catch {
      return setOutcome({ kind: 'warn', text: 'Textul lipit nu e JSON valid. Copiază din nou datele de audit exportate din aplicație, complet.' })
    }
    if (data?.electionId && data.electionId !== election.id) return setOutcome({ kind: 'warn', text: 'Datele de audit aparțin altui scrutin.' })
    setOutcome(verify(data?.ciphertexts, data?.secrets))
  }

  return (
    <section className="section">
      <p className="hint">
        Provocarea Benaloh: înainte de trimitere, aplicația poate dezvălui numerele aleatoare r ale unui buletin. Aici, pe alt dispozitiv decât telefonul,
        browserul recriptează opțiunea declarată și compară: un telefon care ar cripta altceva decât ai ales se vede. Un buletin auditat nu se mai trimite, iar
        aplicația recriptează votul cu r noi, deci secretul votului rămâne.
      </p>
      <h3>Cu codul de audit</h3>
      <form
        className="row gap-s"
        onSubmit={(ev) => {
          ev.preventDefault()
          void checkCode()
        }}
      >
        <input
          className="input mono"
          aria-label="Codul de audit afișat de aplicație"
          placeholder="ABCD-EFGH"
          value={code}
          onChange={(ev) => setCode(ev.target.value)}
          autoComplete="off"
          spellCheck={false}
          maxLength={12}
        />
        <button type="submit" className="btn btn-primary" disabled={busy || !code.trim()}>
          Caută și verifică
        </button>
      </form>
      <h3 className="mt-s">Sau din datele copiate din aplicație</h3>
      <textarea
        className="input mono"
        aria-label="Datele de audit exportate din aplicație"
        rows={8}
        value={text}
        onChange={(ev) => setText(ev.target.value)}
        placeholder='{"electionId": "...", "ciphertexts": [...], "secrets": {"choice": 1, "randomness": [...]}}'
        spellCheck={false}
      />
      <div className="row gap-s mt-s">
        <button type="button" className="btn btn-lg" onClick={checkPasted} disabled={!text.trim()}>
          Verifică buletinul auditat
        </button>
      </div>
      {outcome && (
        <div role="alert" className={`alert mt-s alert-${outcome.kind}`}>
          {outcome.text}
        </div>
      )}
    </section>
  )
}
