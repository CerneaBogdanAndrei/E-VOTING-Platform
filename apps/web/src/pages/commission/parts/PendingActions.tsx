import { useEffect, useState } from 'react'
import { api, type Election, type PendingAction } from '../../../api'
import { canEdit, useAdmin } from '../../../api/admin'
import { formatFullDateTime } from '../../../lib/format'

const LABEL: Record<PendingAction['action'], string> = {
  close: 'Închiderea votului',
  cancel: 'Anularea scrutinului',
  purge: 'Ștergerea datelor personale',
}

const STATUS: Record<PendingAction['status'], string> = {
  pending: 'așteaptă aprobarea',
  approved: 'aprobată și executată',
  rejected: 'respinsă',
  withdrawn: 'retrasă',
  expired: 'expirată',
  failed: 'aprobată, dar n-a putut fi executată',
}

/**
 * Confirmarea dublă: cererile de închidere, anulare sau ștergere a datelor ale acestui scrutin. Un membru cere, iar
 * alt membru (cu altă identitate) aprobă sau respinge; cine a cerut își poate retrage cererea. Totul apare în jurnal.
 */
export function PendingActions({ election, version, onChange }: { election: Election; version: number; onChange: () => void }) {
  const admin = useAdmin()
  const [actions, setActions] = useState<PendingAction[]>([])
  const [busy, setBusy] = useState<string>()
  const [error, setError] = useState<string>()
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let cancelled = false
    api.listActions(election.id).then(
      (list) => !cancelled && setActions(list),
      () => undefined,
    )
    return () => {
      cancelled = true
    }
  }, [election.id, version, reload])

  const decide = async (a: PendingAction, approve: boolean) => {
    setBusy(a.id)
    setError(undefined)
    try {
      if (approve) await api.approveAction(election.id, a.id)
      else await api.rejectAction(election.id, a.id)
      onChange()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(undefined)
      setReload((n) => n + 1)
    }
  }

  const pending = actions.filter((a) => a.status === 'pending')
  const recent = actions.filter((a) => a.status !== 'pending').slice(0, 5)
  if (actions.length === 0) return null

  return (
    <div className="card">
      <h3>Confirmarea dublă</h3>
      <p className="hint">Acțiunile ireversibile le cere un membru al comisiei și le aprobă altul. O cerere neaprobată expiră după 30 de minute.</p>
      {pending.map((a) => {
        const mine = a.requestedBy.id === admin.id
        return (
          <div key={a.id} className="alert alert-warn mt-s" role="status">
            <span>
              <strong>{LABEL[a.action]}</strong>, cerută de {a.requestedBy.name} la {formatFullDateTime(a.requestedAt)}
              {a.reason ? `. Motivul: ${a.reason}` : ''}. {mine ? 'Așteaptă aprobarea altui membru al comisiei. ' : ''}Expiră la{' '}
              {formatFullDateTime(a.expiresAt)}.
            </span>
            {canEdit(admin) && (
              <span className="alert-actions">
                {!mine && (
                  <button type="button" className="btn btn-danger" disabled={!!busy} onClick={() => decide(a, true)}>
                    Aprobă: {LABEL[a.action].toLowerCase()}
                  </button>
                )}
                <button type="button" className="btn" disabled={!!busy} onClick={() => decide(a, false)}>
                  {mine ? 'Retrage cererea' : 'Respinge'}
                </button>
              </span>
            )}
          </div>
        )
      })}
      {recent.length > 0 && (
        <ul className="list-plain mt-s">
          {recent.map((a) => (
            <li key={a.id} className="hint">
              {LABEL[a.action]}: {STATUS[a.status]} (cerută de {a.requestedBy.name}
              {a.decidedBy ? `, hotărâtă de ${a.decidedBy.name}` : ''}){a.error ? `: ${a.error}` : ''}
            </li>
          ))}
        </ul>
      )}
      {error && (
        <div role="alert" className="alert alert-bad mt-s">
          {error}
        </div>
      )}
    </div>
  )
}
