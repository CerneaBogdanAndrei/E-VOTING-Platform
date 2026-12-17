// Membrii comisiei: creare (token-ul se întoarce o singură dată), listare, revocare.

import { Inject, Injectable, NotFoundException } from '@nestjs/common'
import type { AdminIdentity, AdminSession, CommissionMember, CreatedMember } from '@evoting/api'
import { AuditService } from '../audit/audit.service.js'
import { randomToken, sha256 } from '../common/security.js'
import { bad, obj, str } from '../common/validate.js'
import { CONFIG, type AppConfig } from '../config.js'
import { Database } from '../db/database.service.js'
import { adminActor, SESSION_PREFIX } from './admin.guard.js'

interface MemberRow {
  id: string
  name: string
  role: CommissionMember['role']
  created_at: Date
  revoked_at: Date | null
}

const toMember = (r: MemberRow): CommissionMember => ({
  id: r.id,
  name: r.name,
  role: r.role,
  createdAt: r.created_at.toISOString(),
  revokedAt: r.revoked_at ? r.revoked_at.toISOString() : null,
})

@Injectable()
export class MembersService {
  constructor(
    private readonly db: Database,
    private readonly audit: AuditService,
    @Inject(CONFIG) private readonly config: AppConfig,
  ) {}

  /** O sesiune nouă pentru un membru autentificat; token-ul se întoarce o dată, în bază rămâne doar SHA-256. */
  async openSession(admin: AdminIdentity): Promise<AdminSession> {
    const token = `${SESSION_PREFIX}${randomToken(32)}`
    const { rows } = await this.db.query<{ expires_at: Date }>(
      `INSERT INTO commission_sessions (token_hash, member_id, name, role, expires_at)
       VALUES ($1, $2, $3, $4, now() + make_interval(mins => $5)) RETURNING expires_at`,
      [sha256(token), admin.id, admin.name, admin.role, this.config.adminSessionMinutes],
    )
    // sesiunile vechi, expirate de mult, nu mai au ce căuta în bază
    await this.db.query("DELETE FROM commission_sessions WHERE expires_at < now() - interval '7 days'")
    await this.audit.log(adminActor(admin), 'admin.login', null, { member: admin.id })
    return { token, expiresAt: rows[0].expires_at.toISOString(), admin }
  }

  async closeSession(hash: string, admin: AdminIdentity) {
    await this.db.query('UPDATE commission_sessions SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL', [hash])
    await this.audit.log(adminActor(admin), 'admin.logout', null, { member: admin.id })
  }

  async sessionExpiry(hash: string): Promise<string | null> {
    const { rows } = await this.db.query<{ expires_at: Date }>('SELECT expires_at FROM commission_sessions WHERE token_hash = $1', [hash])
    return rows[0]?.expires_at.toISOString() ?? null
  }

  async list(): Promise<CommissionMember[]> {
    const { rows } = await this.db.query<MemberRow>('SELECT id, name, role, created_at, revoked_at FROM commission_members ORDER BY created_at')
    return rows.map(toMember)
  }

  async create(body: unknown, by: AdminIdentity): Promise<CreatedMember> {
    const input = obj(body, 'membrul')
    const name = str(input.name, 'Numele', { max: 120 })
    const role = input.role
    if (role !== 'comisie' && role !== 'observator') throw bad('Rolul e „comisie” sau „observator”')
    const id = `m-${randomToken(4)}`
    const token = randomToken()
    const { rows } = await this.db.query<MemberRow>(
      'INSERT INTO commission_members (id, name, role, token_hash) VALUES ($1, $2, $3, $4) RETURNING id, name, role, created_at, revoked_at',
      [id, name, role, sha256(token)],
    )
    await this.audit.log(adminActor(by), 'member.create', null, { id, name, role })
    return { ...toMember(rows[0]), token }
  }

  /** Token-ul revocat nu mai e acceptat; rândul rămâne, ca jurnalul să poată fi citit în continuare. */
  async revoke(id: string, by: AdminIdentity): Promise<void> {
    const { rowCount } = await this.db.query('UPDATE commission_members SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL', [id])
    if (!rowCount) throw new NotFoundException('Membrul nu există sau e deja revocat')
    // sesiunile lui deschise se închid odată cu revocarea
    await this.db.query('UPDATE commission_sessions SET revoked_at = now() WHERE member_id = $1 AND revoked_at IS NULL', [id])
    await this.audit.log(adminActor(by), 'member.revoke', null, { id })
  }
}
