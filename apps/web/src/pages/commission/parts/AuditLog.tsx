import { useState } from 'react'
import { api, type Election } from '../../../api'
import { ErrorBox } from '../../../components/ui'
import { plural } from '../../../lib/format'
import { useAsync } from '../../../lib/useAsync'

const ACTIONS: Record<string, string> = {
  'election.create': 'Scrutin creat',
  'election.update': 'Scrutin modificat',
  'election.delete': 'Scrutin șters',
  'eligible.import': 'Listă de eligibili importată',
  'eligible.remove': 'CNP-uri scoase din lista de eligibili',
  'trustee.key': 'Cheie de trustee primită',
  'election.public_key': 'Cheia scrutinului publicată',
  'election.dkg_complete': 'Cheia distribuită (t-din-n) e completă',
  'election.open': 'Vot deschis',
  'election.cancel': 'Scrutin anulat',
  'eligible.enroll': 'Alegător adăugat la înscrierea deschisă',
  'trustee.dealing': 'Părțile criptate ale unui trustee primite',
  'trustee.confirm': 'Confirmarea unui trustee primită',
  'trustee.complaint': 'Plângere a unui trustee (parte greșită)',
  'voter.register': 'Alegător înregistrat',
  'voter.reregister': 'Alegător reînregistrat (credential înlocuit)',
  'election.close': 'Vot închis, agregat publicat',
  'tally.partial': 'Decriptare parțială primită',
  'tally.result': 'Rezultat publicat',
  'member.create': 'Membru al comisiei creat',
  'member.revoke': 'Membru al comisiei revocat',
  'voters.electronic': 'Verificat cine a votat electronic (lista de la secție)',
  'trustee.commit': 'Angajamentul cheii unui trustee primit',
  'board.timestamp': 'Marca de timp a registrului primită',
  'election.purge': 'Datele de identitate șterse (GDPR)',
  'action.requested': 'Cerere a unui membru',
  'action.approved': 'Cerere aprobată de alt membru',
  'action.rejected': 'Cerere respinsă de alt membru',
  'action.withdrawn': 'Cerere retrasă',
  'action.failed': 'Cerere aprobată, dar neexecutată',
}

/** Acțiunile care cer confirmarea dublă, cum apar în jurnal. */
const DUAL: Record<string, string> = { close: 'închiderea votului', cancel: 'anularea scrutinului', purge: 'ștergerea datelor de identitate' }

/** „închiderea votului”, plus cine a cerut și cine a aprobat, la cererile confirmate de doi membri. */
function dualSummary(action: string, payload: unknown) {
  const p = (payload ?? {}) as { action?: string; requestedBy?: string; approvedBy?: string; error?: string }
  if (action.startsWith('action.')) return [p.action ? (DUAL[p.action] ?? p.action) : null, p.error].filter(Boolean).join(': ')
  if (p.requestedBy && p.approvedBy) return `cerută de ${p.requestedBy}, aprobată de ${p.approvedBy}`
  return ''
}

/** „2 scoși, 1 cu înregistrarea ștearsă”: ce a făcut o scoatere din listă, doar ca numere. */
function removedSummary(payload: unknown) {
  const p = (payload ?? {}) as { removed?: number; registrationsRemoved?: number; voted?: number }
  const parts = [plural(p.removed ?? 0, 'scos', 'scoși')]
  if (p.registrationsRemoved) parts.push(`${p.registrationsRemoved} cu înregistrarea ștearsă`)
  if (p.voted) parts.push(`${plural(p.voted, 'păstrat', 'păstrați')} (${p.voted === 1 ? 'a votat' : 'au votat'})`)
  return parts.join(', ')
}

/** „12 verificați, 3 au votat electronic”: ce a aflat comisia, doar ca numere. */
function electronicSummary(payload: unknown) {
  const p = (payload ?? {}) as { checked?: number; voted?: number }
  return `${plural(p.checked ?? 0, 'verificat', 'verificați')}, ${p.voted ?? 0} ${p.voted === 1 ? 'a votat' : 'au votat'} electronic`
}

/** Jurnalul de audit al scrutinului (pentru comisie și observatori). Înregistrările alegătorilor sunt doar numărate. */
export function AuditLog({ election }: { election: Election }) {
  const [open, setOpen] = useState(false)
  const log = useAsync(() => (open ? api.getAuditLog(election.id) : Promise.resolve([])), [election.id, open, election.status, election.stats.registered])
  const rows = (log.data ?? []).filter((x) => x.action !== 'voter.register' && x.action !== 'voter.reregister')
  const registrations = (log.data ?? []).length - rows.length
  return (
    <div className="card">
      <div className="row space-between">
        <h3>Jurnal de audit</h3>
        <button type="button" className="btn btn-small" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? 'Ascunde' : 'Arată'}
        </button>
      </div>
      {open && log.error && <ErrorBox error={log.error} />}
      {open && log.data && (
        <ul className="list-plain audit">
          {rows.map((x) => (
            <li key={x.id}>
              <span className="muted small nowrap">{new Date(x.createdAt).toLocaleString('ro-RO')}</span>
              <span>
                {ACTIONS[x.action] ?? x.action}
                {x.action === 'election.close' && (x.payload as { automatic?: boolean } | null)?.automatic && (
                  <span className="muted small"> (automat, la ora închiderii)</span>
                )}
                {x.action === 'eligible.remove' && <span className="muted small"> ({removedSummary(x.payload)})</span>}
                {x.action === 'voters.electronic' && <span className="muted small"> ({electronicSummary(x.payload)})</span>}
                {dualSummary(x.action, x.payload) && <span className="muted small"> ({dualSummary(x.action, x.payload)})</span>}
                {x.action === 'election.cancel' && (x.payload as { reason?: string } | null)?.reason && (
                  <span className="muted small"> (motivul: {(x.payload as { reason: string }).reason})</span>
                )}
              </span>
              <span className="muted small">{x.actor}</span>
            </li>
          ))}
          {registrations > 0 && <li className="muted small">+ {registrations} înregistrări de alegători (fără date personale)</li>}
        </ul>
      )}
    </div>
  )
}
