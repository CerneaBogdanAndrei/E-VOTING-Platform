// Ștergerea datelor de identitate ale unui scrutin încheiat (GDPR, limitarea stocării), după perioada de contestații.
// Se șterg lista de eligibili și legătura persoană–credential; registrul, credentialele publice, dovezile, rezultatul,
// jurnalul de audit și marca de timp rămân, deci verificarea publică dă același rezultat ca înainte. Definitiv: după
// ștergere, baza nu mai primește amprente CNP pentru acel scrutin (trigger-ele din migrarea 016). Folosită de ruta
// comisiei (ElectionsService.purge) și de comanda `npm run purge -w @evoting/backend`.

import type { Queryable } from '../db/database.service.js'

export interface PurgeOutcome {
  eligibleDeleted: number
  registrationsUnlinked: number
  purgedAt: string
}

export class PurgeRefused extends Error {}

/** De când se pot șterge datele: perioada de contestații după rezultat (sau după anulare). null = încă nu se știe. */
export function purgeAvailableAt(row: { status: string; cancelled_at: Date | null; published_at: Date | null }, purgeAfterHours: number): Date | null {
  const base = row.status === 'tallied' ? row.published_at : row.status === 'cancelled' ? row.cancelled_at : null
  return base ? new Date(base.getTime() + purgeAfterHours * 3600_000) : null
}

export async function purgeIdentity(
  client: Queryable,
  electionId: string,
  { actor, purgeAfterHours, now = new Date(), extra = {} }: { actor: string; purgeAfterHours: number; now?: Date; extra?: Record<string, unknown> },
): Promise<PurgeOutcome> {
  const { rows } = await client.query<{ status: string; cancelled_at: Date | null; purged_at: Date | null; published_at: Date | null }>(
    `SELECT e.status, e.cancelled_at, e.purged_at, (SELECT published_at FROM results r WHERE r.election_id = e.id) AS published_at
     FROM elections e WHERE e.id = $1 FOR UPDATE`,
    [electionId],
  )
  const e = rows[0]
  if (!e) throw new PurgeRefused('Scrutinul nu există')
  if (e.purged_at) throw new PurgeRefused('Datele de identitate ale scrutinului au fost deja șterse')
  const available = purgeAvailableAt(e, purgeAfterHours)
  if (!available) throw new PurgeRefused('Datele de identitate se șterg doar după rezultat (sau după anulare)')
  if (now < available) {
    throw new PurgeRefused(`Perioada de contestații nu s-a încheiat: datele se pot șterge de la ${available.toISOString()}`)
  }
  const eligible = await client.query<{ n: number }>('SELECT count(*)::int AS n FROM eligible_voters WHERE election_id = $1', [electionId])
  // întâi legătura persoană–credential (cheia străină spre eligibili), apoi lista de eligibili
  const unlinked = await client.query('UPDATE registrations SET cnp_hmac = NULL WHERE election_id = $1 AND cnp_hmac IS NOT NULL', [electionId])
  const deleted = await client.query('DELETE FROM eligible_voters WHERE election_id = $1', [electionId])
  const purged = await client.query<{ purged_at: Date }>('UPDATE elections SET purged_at = now(), purged_eligible = $2 WHERE id = $1 RETURNING purged_at', [
    electionId,
    eligible.rows[0].n,
  ])
  const outcome: PurgeOutcome = {
    eligibleDeleted: deleted.rowCount ?? 0,
    registrationsUnlinked: unlinked.rowCount ?? 0,
    purgedAt: purged.rows[0].purged_at.toISOString(),
  }
  // în jurnal (append-only, cu lanț): doar numerele
  await client.query('INSERT INTO audit_log (election_id, actor, action, payload) VALUES ($1, $2, $3, $4)', [
    electionId,
    actor,
    'election.purge',
    JSON.stringify({ eligibleDeleted: outcome.eligibleDeleted, registrationsUnlinked: outcome.registrationsUnlinked, ...extra }),
  ])
  return outcome
}
