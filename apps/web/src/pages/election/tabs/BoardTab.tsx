import { useState, type FormEvent } from 'react'
import { checkOwnEntry } from '@evoting/crypto'
import { api, type BoardEntry, type Election } from '../../../api'
import { ErrorBox, Fingerprint, Hash, Icon } from '../../../components/ui'
import { formatDateTime } from '../../../lib/format'
import { useAsync } from '../../../lib/useAsync'

const PAGE_SIZE = 50

/**
 * Registrul public (bulletin board-ul): căutarea după codul de urmărire (verificată local) și intrările, pe pagini.
 * Lanțul se vede: la trecerea peste un rând, „hash-ul anterior” al lui se aprinde împreună cu codul rândului spre care arată.
 */
export function BoardTab({ election }: { election: Election }) {
  const [page, setPage] = useState(1)
  const board = useAsync(() => api.getBoardPage(election.id, page, PAGE_SIZE), [election.id, election.stats.ballots, page])
  const [code, setCode] = useState('')
  // codul căutat se păstrează lângă intrarea găsită: verificarea se face față de el, nu față de ce scrie acum în câmp
  // `latest`: la revot, ultimul buletin al aceluiași credential, dacă e altul decât cel găsit (doar el se numără)
  const [lookup, setLookup] = useState<{ entry?: BoardEntry; latest?: BoardEntry; code?: string; error?: string; busy?: boolean }>({})
  // rândul peste care e mouse-ul (sau focusul): perechea lui din lanț se evidențiază
  const [hover, setHover] = useState<BoardEntry>()

  const search = async (ev: FormEvent) => {
    ev.preventDefault()
    const searched = code.trim()
    if (!searched) return
    setLookup({ busy: true })
    try {
      const entry = await api.findBallot(election.id, searched)
      const latest = election.allowRevote ? await api.findBallotByCredential(election.id, entry.credentialPubkey).catch(() => undefined) : undefined
      setLookup({ entry, code: searched, latest: latest && latest.seq > entry.seq ? latest : undefined })
    } catch (err) {
      setLookup({ error: err instanceof Error ? err.message : String(err) })
    }
  }

  // hash-urile intrării găsite se recalculează în browser și se compară cu codul căutat
  const found = lookup.entry && lookup.code ? { entry: lookup.entry, check: checkOwnEntry(election.id, lookup.entry, { trackingCode: lookup.code }) } : null
  const pages = board.data ? Math.max(1, Math.ceil(board.data.total / PAGE_SIZE)) : 1

  return (
    <section className="section">
      <p className="hint">
        Fiecare buletin primit intră aici, criptat, și conține hash-ul celui de dinainte: orice modificare ulterioară rupe lanțul. Caută-ți buletinul după codul
        de urmărire primit în aplicație. Dungile colorate sunt amprenta codului, aceeași ca pe chitanța din aplicație; un cod și „hash-ul anterior” al
        buletinului următor au aceleași culori.
      </p>

      <form className="search" onSubmit={search}>
        <input
          className="input mono"
          aria-label="Codul de urmărire"
          placeholder="Cod de urmărire (64 de caractere hex)"
          value={code}
          onChange={(ev) => setCode(ev.target.value)}
          spellCheck={false}
        />
        <button className="btn btn-primary" disabled={lookup.busy}>
          Caută
        </button>
      </form>
      {found && (
        <div role="alert" className={`alert ${found.check.ok ? 'alert-ok' : 'alert-bad'}`}>
          <span>
            {found.check.ok
              ? `Buletinul #${found.entry.seq} e în registru, primit la ${formatDateTime(found.entry.receivedAt)}. Hash-ul recalculat în browser corespunde codului.`
              : 'Intrarea găsită nu corespunde codului: conținutul a fost modificat. Raportează comisiei.'}
            {found.check.ok &&
              lookup.latest &&
              ` Același alegător a votat din nou mai târziu (buletinul #${lookup.latest.seq}, primit la ${formatDateTime(lookup.latest.receivedAt)}): la numărare intră doar ultimul lui buletin, deci acesta a fost înlocuit.`}
          </span>
          {found.check.ok && (
            <span className="fp-compare" title="Aceeași amprentă ca pe chitanța din aplicație">
              <Fingerprint hash={found.entry.hash} />
            </span>
          )}
        </div>
      )}
      {lookup.error && (
        <div role="alert" className="alert alert-bad">
          {lookup.error}
        </div>
      )}

      {board.error && <ErrorBox error={board.error} onRetry={board.reload} />}
      {board.data && board.data.total === 0 && (
        <div className="state">
          <span className="state-title">Niciun buletin încă</span>
          {election.status === 'draft' ? 'Votul nu s-a deschis.' : 'Primul vot trimis din aplicație apare aici în câteva secunde.'}
        </div>
      )}
      {board.data && board.data.total > 0 && (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th className="num">#</th>
                  <th>Cod de urmărire</th>
                  <th className="hide-sm">Hash anterior</th>
                  <th className="hide-sm">Credential</th>
                  <th className="hide-sm">Criptotexte</th>
                  <th>Primit</th>
                </tr>
              </thead>
              <tbody>
                {board.data.entries.map((b) => (
                  <tr
                    key={b.seq}
                    className={lookup.entry?.seq === b.seq ? 'row-hit' : undefined}
                    onMouseEnter={() => setHover(b)}
                    onMouseLeave={() => setHover(undefined)}
                    onFocus={() => setHover(b)}
                    onBlur={() => setHover(undefined)}
                  >
                    <td className="num">{b.seq}</td>
                    <td>
                      <Hash value={b.hash} linked={hover?.prevHash === b.hash} fingerprint />
                    </td>
                    <td className="hide-sm">
                      <Hash value={b.prevHash} linked={hover?.seq === b.seq} fingerprint />
                    </td>
                    <td className="hide-sm">
                      <Hash value={b.credentialPubkey} head={6} tail={4} />
                    </td>
                    <td className="muted hide-sm">{b.ciphertexts.length} × (A, B)</td>
                    <td className="muted nowrap">{formatDateTime(b.receivedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <div className="pager">
              <button type="button" className="btn btn-small" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                <Icon name="back" size={16} /> Mai noi
              </button>
              <span className="muted small">
                Pagina {page} din {pages}, {board.data.total} buletine
              </span>
              <button type="button" className="btn btn-small" disabled={page >= pages} onClick={() => setPage(page + 1)}>
                Mai vechi <Icon name="next" size={16} />
              </button>
            </div>
          )}
        </>
      )}
    </section>
  )
}
