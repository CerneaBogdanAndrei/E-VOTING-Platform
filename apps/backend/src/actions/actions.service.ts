// Confirmarea dublă (principiul celor „patru ochi”): închiderea votului, anularea scrutinului și ștergerea datelor de
// identitate le cere un membru al comisiei și le aprobă alt membru, cu altă identitate. Cererea se validează imediat
// (ca greșelile să se vadă la cerere, nu la aprobare), expiră după 30 de minute și se execută abia la aprobare.
// Cererea, aprobarea, respingerea sau retragerea apar în jurnalul de audit, cu numele fiecărui membru. Închiderea
// automată, la ora stabilită dinainte, nu cere aprobare.

import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import type { AdminIdentity, DualControlAction, Election, PendingAction } from '@evoting/api'
import { adminActor } from '../admin/admin.guard.js'
import { AuditService } from '../audit/audit.service.js'
import { CONFIG, type AppConfig } from '../config.js'
import { randomToken } from '../common/security.js'
import { bad, obj } from '../common/validate.js'
import { Database, type Queryable } from '../db/database.service.js'
import { ElectionsRepository } from '../elections/elections.repository.js'
import { ElectionsService } from '../elections/elections.service.js'
import { purgeAvailableAt } from '../elections/purge.js'

const ACTION_TTL_MINUTES = 30

interface ActionRow {
  id: string
  election_id: string
  action: DualControlAction
  reason: string | null
  requested_by_id: string
  requested_by_name: string
  requested_at: Date
  expires_at: Date
  status: PendingAction['status']
  decided_by_id: string | null
  decided_by_name: string | null
  decided_at: Date | null
  error: string | null
}

const toAction = (r: ActionRow): PendingAction => ({
  id: r.id,
  electionId: r.election_id,
  action: r.action,
  reason: r.reason,
  requestedBy: { id: r.requested_by_id, name: r.requested_by_name },
  requestedAt: r.requested_at.toISOString(),
  expiresAt: r.expires_at.toISOString(),
  status: r.status,
  decidedBy: r.decided_by_id ? { id: r.decided_by_id, name: r.decided_by_name! } : null,
  decidedAt: r.decided_at?.toISOString() ?? null,
  error: r.error,
})

@Injectable()
export class ActionsService {
  constructor(
    private readonly db: Database,
    private readonly elections: ElectionsRepository,
    private readonly commission: ElectionsService,
    private readonly audit: AuditService,
    @Inject(CONFIG) private readonly config: AppConfig,
  ) {}

  /** Cererile expirate nu mai pot fi aprobate. */
  private async expire(client: Queryable, id: string) {
    await client.query("UPDATE pending_actions SET status = 'expired' WHERE election_id = $1 AND status = 'pending' AND expires_at <= now()", [id])
  }

  async list(id: string): Promise<PendingAction[]> {
    await this.elections.exists(id)
    await this.expire(this.db, id)
    const { rows } = await this.db.query<ActionRow>('SELECT * FROM pending_actions WHERE election_id = $1 ORDER BY requested_at DESC LIMIT 50', [id])
    return rows.map(toAction)
  }

  async request(id: string, body: unknown, by: AdminIdentity): Promise<PendingAction> {
    const input = obj(body, 'cererea') as { action?: unknown; reason?: unknown; confirm?: unknown }
    const action = input.action
    if (action !== 'close' && action !== 'cancel' && action !== 'purge') throw bad('Acțiunea e „close”, „cancel” sau „purge”')
    return this.db.transaction(async (client) => {
      const e = await this.elections.lock(client, id)
      let reason: string | null = null
      // aceleași condiții ca la execuție, ca o cerere imposibilă să fie refuzată imediat
      if (action === 'close' && e.status !== 'open') throw new ConflictException('Scrutinul nu este deschis')
      if (action === 'cancel') {
        reason = typeof input.reason === 'string' ? input.reason.trim() : ''
        if (reason.length < 5) throw bad('Motivul anulării trebuie explicat (cel puțin 5 caractere)')
        if (reason.length > 500) throw bad('Motivul anulării are cel mult 500 de caractere')
        if (e.status !== 'open' && e.status !== 'closed') throw new ConflictException('Scrutinul nu mai poate fi anulat')
      }
      if (action === 'purge') {
        if (input.confirm !== id) throw bad('Ca să confirmi ștergerea definitivă, scrie ID-ul scrutinului')
        if (e.purged_at) throw new ConflictException('Datele de identitate ale scrutinului au fost deja șterse')
        const { rows } = await client.query<{ status: string; cancelled_at: Date | null; published_at: Date | null }>(
          'SELECT e.status, e.cancelled_at, (SELECT published_at FROM results r WHERE r.election_id = e.id) AS published_at FROM elections e WHERE e.id = $1',
          [id],
        )
        const available = purgeAvailableAt(rows[0], this.config.purgeAfterHours)
        if (!available) throw new ConflictException('Datele de identitate se șterg doar după rezultat (sau după anulare)')
        if (available > new Date())
          throw new ConflictException(`Perioada de contestații nu s-a încheiat: datele se pot șterge de la ${available.toISOString()}`)
      }
      await this.expire(client, id)
      const existing = await client.query("SELECT 1 FROM pending_actions WHERE election_id = $1 AND action = $2 AND status = 'pending'", [id, action])
      if (existing.rowCount) throw new ConflictException('Există deja o cerere în așteptare pentru această acțiune')
      const { rows } = await client.query<ActionRow>(
        `INSERT INTO pending_actions (id, election_id, action, reason, requested_by_id, requested_by_name, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, now() + make_interval(mins => $7)) RETURNING *`,
        [`act-${randomToken(6)}`, id, action, reason, by.id, by.name, ACTION_TTL_MINUTES],
      )
      await this.audit.log(adminActor(by), 'action.requested', id, { id: rows[0].id, action, reason }, client)
      return toAction(rows[0])
    })
  }

  /** Cererea în așteptare, blocată până la sfârșitul tranzacției (două aprobări simultane nu trec amândouă). */
  private async pending(client: Queryable, id: string, actionId: string): Promise<ActionRow> {
    await this.expire(client, id)
    const { rows } = await client.query<ActionRow>('SELECT * FROM pending_actions WHERE id = $1 AND election_id = $2 FOR UPDATE', [actionId, id])
    const a = rows[0]
    if (!a) throw new NotFoundException('Cererea nu există')
    if (a.status !== 'pending')
      throw new ConflictException(a.status === 'expired' ? 'Cererea a expirat; trebuie făcută din nou' : 'Cererea a fost deja hotărâtă')
    return a
  }

  async approve(id: string, actionId: string, by: AdminIdentity): Promise<Election> {
    const a = await this.db.transaction(async (client) => {
      const row = await this.pending(client, id, actionId)
      if (row.requested_by_id === by.id) throw new ForbiddenException('Cererea trebuie aprobată de alt membru al comisiei decât cel care a făcut-o')
      await client.query("UPDATE pending_actions SET status = 'approved', decided_by_id = $2, decided_by_name = $3, decided_at = now() WHERE id = $1", [
        actionId,
        by.id,
        by.name,
      ])
      await this.audit.log(adminActor(by), 'action.approved', id, { id: actionId, action: row.action, requestedBy: row.requested_by_name }, client)
      return row
    })
    const extra = { actionId, requestedBy: a.requested_by_name, approvedBy: by.name }
    try {
      if (a.action === 'close') return await this.commission.close(id, adminActor(by), extra)
      if (a.action === 'cancel') return await this.commission.cancel(id, { reason: a.reason }, by, extra)
      return await this.commission.purge(id, { confirm: id }, by, extra)
    } catch (err) {
      // aprobată, dar starea s-a schimbat între timp (de exemplu închiderea automată): cererea rămâne „eșuată”
      const message = err instanceof Error ? err.message : String(err)
      await this.db.query("UPDATE pending_actions SET status = 'failed', error = $2 WHERE id = $1", [actionId, message.slice(0, 500)])
      await this.audit.log(adminActor(by), 'action.failed', id, { id: actionId, action: a.action, error: message.slice(0, 200) })
      throw err
    }
  }

  /** Respingerea, de alt membru, sau retragerea, de cel care a cerut. */
  async reject(id: string, actionId: string, by: AdminIdentity): Promise<PendingAction> {
    return this.db.transaction(async (client) => {
      const row = await this.pending(client, id, actionId)
      const status = row.requested_by_id === by.id ? 'withdrawn' : 'rejected'
      const { rows } = await client.query<ActionRow>(
        'UPDATE pending_actions SET status = $2, decided_by_id = $3, decided_by_name = $4, decided_at = now() WHERE id = $1 RETURNING *',
        [actionId, status, by.id, by.name],
      )
      await this.audit.log(adminActor(by), status === 'withdrawn' ? 'action.withdrawn' : 'action.rejected', id, { id: actionId, action: row.action }, client)
      return toAction(rows[0])
    })
  }
}
