// Formularul unui scrutin, folosit la creare și la modificare (în configurare).

import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import {
  ACTIVE_AUTHENTICATION_LABEL,
  contestGroups,
  DEFAULT_QUORUM,
  MAX_CONTESTS,
  QUORUM_PRESETS,
  sameQuorum,
  type ActiveAuthenticationPolicy,
  type CreateElectionInput,
  type Election,
} from '../../api'
import { Icon } from '../../components/ui'

interface Row {
  key: number
  name: string
  description: string
}

interface ContestRows {
  key: number
  title: string
  candidates: Row[]
}

let nextKey = 1
const row = (name = '', description = ''): Row => ({ key: nextKey++, name, description })
const contestRows = (title = '', candidates: Row[] = [row(), row()]): ContestRows => ({ key: nextKey++, title, candidates })

/** Valoare pentru <input type="datetime-local">, în ora locală. */
function localInput(date: Date) {
  const d = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return d.toISOString().slice(0, 16)
}

/** Implicit: de mâine la 8:00, timp de trei zile, până la 18:00. */
function defaultInterval() {
  const opens = new Date(Date.now() + 86_400_000)
  opens.setHours(8, 0, 0, 0)
  const closes = new Date(opens.getTime() + 2 * 86_400_000 + 10 * 3_600_000)
  return { opensAt: localInput(opens), closesAt: localInput(closes) }
}

export function ElectionForm({
  initial,
  submitLabel,
  onSubmit,
}: {
  /** Scrutinul existent, la modificare. Fără el, formularul e de creare (cu trustees). */
  initial?: Election
  submitLabel: string
  onSubmit: (input: CreateElectionInput) => Promise<void>
}) {
  const editing = !!initial
  const [title, setTitle] = useState(initial?.title ?? '')
  const [opensAt, setOpensAt] = useState(() => (initial ? localInput(new Date(initial.opensAt)) : defaultInterval().opensAt))
  const [closesAt, setClosesAt] = useState(() => (initial ? localInput(new Date(initial.closesAt)) : defaultInterval().closesAt))
  // scrutinele de pe buletin; de obicei unul singur (titlul lui e titlul scrutinului)
  const [contests, setContests] = useState<ContestRows[]>(() =>
    initial
      ? contestGroups(initial).map((g) =>
          contestRows(
            g.contest.title,
            g.candidates.filter((c) => c.kind === 'candidate').map((c) => row(c.name, c.description)),
          ),
        )
      : [contestRows()],
  )
  const [allowRevote, setAllowRevote] = useState(() => initial?.allowRevote ?? false)
  // 0 = toți trustees (n-din-n); altfel pragul t
  const [threshold, setThreshold] = useState(0)
  const [allowBlank, setAllowBlank] = useState(() => initial?.candidates.some((c) => c.kind === 'blank') ?? false)
  const [requireNfc, setRequireNfc] = useState(() => initial?.requireNfc ?? false)
  const [activeAuthentication, setActiveAuthentication] = useState<ActiveAuthenticationPolicy>(() => initial?.activeAuthentication ?? 'if-available')
  // indexul din QUORUM_PRESETS; un cvorum setat altfel (din API) rămâne neschimbat cât timp nu se alege altul
  const [quorumIndex, setQuorumIndex] = useState(() => QUORUM_PRESETS.findIndex((p) => sameQuorum(p.quorum, initial?.quorum ?? DEFAULT_QUORUM)))
  const [trustees, setTrustees] = useState<Row[]>([row('Comisia electorală'), row('Observatori independenți'), row('Reprezentanții candidaților')])
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const update = (list: Row[], set: (r: Row[]) => void, key: number, patch: Partial<Row>) => set(list.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  const setContest = (key: number, patch: Partial<ContestRows>) => setContests((all) => all.map((c) => (c.key === key ? { ...c, ...patch } : c)))

  const move = (contest: ContestRows, index: number, delta: number) => {
    const next = [...contest.candidates]
    const [item] = next.splice(index, 1)
    next.splice(index + delta, 0, item)
    setContest(contest.key, { candidates: next })
  }
  const many = contests.length > 1
  const named = trustees.filter((t) => t.name.trim()).length
  // pragul ales rămâne valabil doar cât e între 2 și n − 1; dacă se scot trustees, revine la „toți”
  const effectiveThreshold = threshold > 1 && threshold < named ? threshold : 0

  const submit = async (ev: FormEvent) => {
    ev.preventDefault()
    setError(undefined)
    setBusy(true)
    try {
      const clean = (rows: Row[]) => rows.filter((c) => c.name.trim()).map((c) => ({ name: c.name.trim(), description: c.description.trim() }))
      await onSubmit({
        title: title.trim(),
        opensAt: new Date(opensAt).toISOString(),
        closesAt: new Date(closesAt).toISOString(),
        ...(many
          ? { contests: contests.map((c) => ({ title: c.title.trim(), candidates: clean(c.candidates) })) }
          : { candidates: clean(contests[0].candidates) }),
        trustees: trustees.filter((t) => t.name.trim()).map((t) => ({ name: t.name.trim() })),
        allowBlank,
        requireNfc,
        activeAuthentication,
        allowRevote,
        ...(!editing && effectiveThreshold ? { threshold: effectiveThreshold } : {}),
        ...(quorumIndex >= 0 ? { quorum: QUORUM_PRESETS[quorumIndex].quorum } : {}),
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setBusy(false)
    }
  }

  return (
    <form className="form" onSubmit={submit}>
      <div className="card">
        <label className="field">
          <span>Titlu</span>
          <input
            className="input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="ex. Reprezentanți studenți – Consiliul Facultății"
            required
          />
        </label>
        <div className="grid-2">
          <label className="field">
            <span>Deschidere</span>
            <input className="input" type="datetime-local" value={opensAt} onChange={(e) => setOpensAt(e.target.value)} required />
          </label>
          <label className="field">
            <span>Închidere</span>
            <input className="input" type="datetime-local" value={closesAt} min={opensAt} onChange={(e) => setClosesAt(e.target.value)} required />
          </label>
        </div>
        <p className="hint">
          Votul se poate trimite doar în acest interval. Comisia poate deschide mai devreme sau închide mai devreme; la ora închiderii, serverul închide singur
          scrutinul.
        </p>
      </div>

      {contests.map((contest, k) => {
        const rows = contest.candidates
        const setRows = (next: Row[]) => setContest(contest.key, { candidates: next })
        return (
          <div className="card" key={contest.key}>
            {many ? (
              <div className="row-edit row-edit-short">
                <span className="row-index">{k + 1}</span>
                <input
                  className="input"
                  aria-label={`Titlul scrutinului ${k + 1} de pe buletin`}
                  placeholder="Titlul acestui scrutin (ex. Senatul universitar)"
                  value={contest.title}
                  onChange={(e) => setContest(contest.key, { title: e.target.value })}
                  required
                />
                <button
                  type="button"
                  className="btn btn-icon"
                  onClick={() => setContests(contests.filter((x) => x.key !== contest.key))}
                  aria-label={`Scoate scrutinul ${k + 1}`}
                  title="Scoate scrutinul"
                >
                  <Icon name="cross" />
                </button>
              </div>
            ) : (
              <h3>Candidați</h3>
            )}
            <p className="hint">
              Ordinea definește poziția în vectorul de vot și nu se mai schimbă după deschidere.
              {many ? ' Alegătorul alege câte o opțiune în fiecare scrutin.' : ''}
            </p>
            {rows.map((c, i) => (
              <div key={c.key} className="row-edit">
                <span className="row-index">{i + 1}</span>
                <input
                  className="input"
                  placeholder="Nume"
                  aria-label={`Numele candidatului ${i + 1}`}
                  value={c.name}
                  onChange={(e) => update(rows, setRows, c.key, { name: e.target.value })}
                />
                <input
                  className="input"
                  aria-label={`Descrierea candidatului ${i + 1}`}
                  placeholder="Descriere (ex. Calculatoare, anul III)"
                  value={c.description}
                  onChange={(e) => update(rows, setRows, c.key, { description: e.target.value })}
                />
                <button
                  type="button"
                  className="btn btn-icon"
                  onClick={() => move(contest, i, -1)}
                  disabled={i === 0}
                  aria-label={`Mută candidatul ${i + 1} în sus`}
                  title="Mută în sus"
                >
                  <Icon name="up" />
                </button>
                <button
                  type="button"
                  className="btn btn-icon"
                  onClick={() => move(contest, i, 1)}
                  disabled={i === rows.length - 1}
                  aria-label={`Mută candidatul ${i + 1} în jos`}
                  title="Mută în jos"
                >
                  <Icon name="down" />
                </button>
                <button
                  type="button"
                  className="btn btn-icon"
                  onClick={() => setRows(rows.filter((x) => x.key !== c.key))}
                  disabled={rows.length <= 2}
                  aria-label={`Șterge candidatul ${i + 1}`}
                  title={rows.length <= 2 ? 'Un scrutin are cel puțin doi candidați' : 'Șterge candidatul'}
                >
                  <Icon name="cross" />
                </button>
              </div>
            ))}
            <div className="row gap-s">
              <button type="button" className="btn btn-small" onClick={() => setRows([...rows, row()])}>
                + Candidat
              </button>
              {k === contests.length - 1 && (
                <label className="check">
                  <input type="checkbox" checked={allowBlank} onChange={(e) => setAllowBlank(e.target.checked)} />
                  Permite votul alb (ultima opțiune{many ? ' a fiecărui scrutin' : ''}, numărat separat)
                </label>
              )}
            </div>
          </div>
        )
      })}
      <div className="row gap-s">
        <button
          type="button"
          className="btn btn-small"
          disabled={contests.length >= MAX_CONTESTS}
          onClick={() => setContests([...contests.map((c, k) => (k === 0 && !many && !c.title ? { ...c, title: title.trim() } : c)), contestRows()])}
        >
          + Încă un scrutin pe același buletin
        </button>
        <span className="hint">De exemplu Consiliul Facultății și Senatul: o singură înregistrare și un singur vot, câte o alegere în fiecare.</span>
      </div>

      <div className="card">
        <h3>Înregistrarea alegătorilor</h3>
        <label className="check">
          <input type="checkbox" checked={requireNfc} onChange={(e) => setRequireNfc(e.target.checked)} />
          Doar cu cartea electronică (NFC): fără scanarea optică a buletinului
        </label>
        <p className="hint">
          Scanarea optică (OCR) merge cu orice carte de identitate, dar acceptă orice MRZ cu cifre de control corecte, inclusiv unul printat. Citirea cipului
          (NFC) verifică semnătura statului (Passive Authentication), deci nu poate fi falsificată, dar cere o carte electronică (CEI) și un telefon cu NFC.
        </p>
        {requireNfc && (
          <>
            <label className="field mt-s">
              <span>Active Authentication (cipul semnează provocarea serverului la înscriere)</span>
              <select className="input" value={activeAuthentication} onChange={(e) => setActiveAuthentication(e.target.value as ActiveAuthenticationPolicy)}>
                {(Object.keys(ACTIVE_AUTHENTICATION_LABEL) as ActiveAuthenticationPolicy[]).map((p) => (
                  <option key={p} value={p}>
                    {ACTIVE_AUTHENTICATION_LABEL[p]}
                  </option>
                ))}
              </select>
            </label>
            <p className="hint">
              Chiar înaintea înscrierii, serverul dă telefonului 8 octeți aleatori, iar cipul îi semnează cu cheia lui secretă, pusă de stat. O copie a datelor
              pe alt cip, sau o semnătură veche înregistrată, nu trece. „Dacă e disponibilă”: o cere doar documentelor care o au (DG15 pe cip); celelalte rămân
              acceptate. „Obligatorie”: documentele fără Active Authentication sunt refuzate.
            </p>
          </>
        )}
      </div>

      <div className="card">
        <h3>Revotul</h3>
        <label className="check">
          <input type="checkbox" checked={allowRevote} onChange={(e) => setAllowRevote(e.target.checked)} />
          Ultimul vot contează: alegătorul poate vota din nou, iar la numărare intră doar ultimul lui buletin
        </label>
        <p className="hint">
          Modelul din Estonia, împotriva constrângerii: cine a fost forțat să voteze într-un anume fel poate vota din nou mai târziu, singur. Toate buletinele
          rămân pe board, iar verificatorul public numără la fel. Fără bifă, primul vot e definitiv.
        </p>
      </div>

      <div className="card">
        <h3>Cvorum</h3>
        <label className="field">
          <span>Câți alegători trebuie să voteze ca scrutinul să fie valid</span>
          <select className="input" value={quorumIndex} onChange={(e) => setQuorumIndex(Number(e.target.value))}>
            {quorumIndex < 0 && <option value={-1}>Setarea actuală ({initial ? `${initial.quorum.numerator}/${initial.quorum.denominator} + 1` : ''})</option>}
            {QUORUM_PRESETS.map((p, i) => (
              <option key={p.label} value={i}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        <p className="hint">
          Se socotește din alegătorii eligibili și se compară cu numărul celor care au votat. Apare în panoul comisiei, pe pagina publică și în procesul-verbal
          („atins” sau „neatins”); ce urmează dacă nu e atins decide comisia, după regulamentul ei.
        </p>
      </div>

      {!editing && (
        <div className="card">
          <h3>Trustees</h3>
          <p className="hint">Fiecare generează local o parte din cheie cu CLI-ul de trustee.</p>
          {trustees.map((t, i) => (
            <div key={t.key} className="row-edit row-edit-short">
              <span className="row-index">{i + 1}</span>
              <input
                className="input"
                aria-label={`Numele trustee-ului ${i + 1}`}
                value={t.name}
                onChange={(e) => update(trustees, setTrustees, t.key, { name: e.target.value })}
              />
              <button
                type="button"
                className="btn btn-icon"
                onClick={() => setTrustees(trustees.filter((x) => x.key !== t.key))}
                disabled={trustees.length <= 1}
                aria-label={`Șterge trustee-ul ${i + 1}`}
                title="Șterge trustee-ul"
              >
                <Icon name="cross" />
              </button>
            </div>
          ))}
          <button type="button" className="btn btn-small" onClick={() => setTrustees([...trustees, row()])}>
            + Trustee
          </button>
          <label className="field mt-s">
            <span>Decriptarea rezultatului cere</span>
            <select className="input" value={effectiveThreshold} onChange={(e) => setThreshold(Number(e.target.value))}>
              <option value={0}>Toți trustees ({named})</option>
              {Array.from({ length: Math.max(0, named - 2) }, (_, i) => i + 2).map((t) => (
                <option key={t} value={t}>
                  Oricare {t} din {named}
                </option>
              ))}
            </select>
          </label>
          <p className="hint">
            {effectiveThreshold > 0
              ? `Cu ${effectiveThreshold} din ${named}: dacă un trustee își pierde cheia sau lipsește, rezultatul se poate decripta fără el; ${effectiveThreshold - 1 === 1 ? 'un singur trustee nu poate' : `${effectiveThreshold - 1} trustees nu pot`} decripta nimic singuri. Cheia se generează distribuit, în trei runde (keygen, share, confirm).`
              : 'Cu toți: un singur trustee cinstit ajunge ca nimeni să nu poată decripta voturi individuale, dar dacă unul își pierde cheia, rezultatul nu mai poate fi decriptat.'}
          </p>
        </div>
      )}
      {editing && <p className="hint">Trustees nu se pot schimba după creare: au primit deja token-urile. Pentru alți trustees, creează un scrutin nou.</p>}

      {error && (
        <div role="alert" className="alert alert-bad">
          {error}
        </div>
      )}
      <div className="row gap-s">
        <button className="btn btn-primary" disabled={busy}>
          {busy ? 'Se salvează…' : submitLabel}
        </button>
        <Link to={initial ? `/comisie/${initial.id}` : '/comisie'} className="btn">
          Renunță
        </Link>
      </div>
    </form>
  )
}
