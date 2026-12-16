import { Injectable } from '@nestjs/common'
import type { AuditLogEntry } from '@evoting/api'
import { Database, type Queryable } from '../db/database.service.js'

/**
 * Jurnalul de audit: acțiunile comisiei, ale trustees și ale serverului, cu ora lor. E append-only, iar lanțul lui de
 * hash-uri (numărul, hash-ul anterior, ora și hash-ul fiecărei intrări) îl calculează baza de date, în trigger-ul din
 * migrarea 013; aici doar se scrie acțiunea și se citește lanțul.
 */
@Injectable()
export class AuditService {
  constructor(private readonly db: Database) {}

  async log(actor: string, action: string, electionId: string | null, payload: unknown = null, client: Queryable = this.db) {
    await client.query('INSERT INTO audit_log (election_id, actor, action, payload) VALUES ($1, $2, $3, $4)', [
      electionId,
      actor,
      action,
      payload === null ? null : JSON.stringify(payload),
    ])
  }

  async list(electionId: string): Promise<AuditLogEntry[]> {
    const { rows } = await this.db.query<{ seq: string; actor: string; action: string; payload: unknown; created_text: string }>(
      'SELECT seq, actor, action, payload, created_text FROM audit_log WHERE election_id = $1 ORDER BY seq',
      [electionId],
    )
    return rows.map((r) => ({ id: Number(r.seq), actor: r.actor, action: r.action, payload: r.payload, createdAt: r.created_text }))
  }
}
