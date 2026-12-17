// Buletinele auditate (Benaloh): publicarea lor de către aplicație, sub un cod scurt, și citirea după cod, pe site,
// pe alt dispozitiv. Serverul verifică doar forma; dacă aplicația a criptat altceva decât a declarat, buletinul se
// păstrează exact așa, ca diferența să se vadă la verificare.

import { ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { ApiError, newAuditCode, normalizeAuditCode, parseAuditedBallot, type AuditedBallot } from '@evoting/api'
import { bad } from '../common/validate.js'
import { Database } from '../db/database.service.js'

interface AuditedRow {
  code: string
  election_id: string
  ciphertexts: AuditedBallot['ciphertexts']
  secrets: AuditedBallot['secrets']
  created_at: Date
}

const toAudited = (r: AuditedRow): AuditedBallot => ({
  code: r.code,
  electionId: r.election_id,
  ciphertexts: r.ciphertexts,
  secrets: r.secrets,
  createdAt: r.created_at.toISOString(),
})

@Injectable()
export class AuditedBallotsService {
  constructor(private readonly db: Database) {}

  async publish(id: string, body: unknown): Promise<AuditedBallot> {
    const { rows } = await this.db.query<{ status: string; public_key: string | null; candidates: number; contests: number }>(
      `SELECT e.status, e.public_key,
         (SELECT count(*)::int FROM candidates c WHERE c.election_id = e.id) AS candidates,
         (SELECT count(*)::int FROM contests s WHERE s.election_id = e.id) AS contests
       FROM elections e WHERE e.id = $1`,
      [id],
    )
    const e = rows[0]
    if (!e) throw new NotFoundException('Scrutinul nu există')
    if (e.status !== 'open' || !e.public_key) throw new ConflictException('Buletinele se auditează doar cât votul e deschis')
    let input
    try {
      input = parseAuditedBallot(body, e.candidates, e.contests)
    } catch (err) {
      throw bad(err instanceof ApiError ? err.message : 'Buletin auditat invalid')
    }
    // codul e aleator; la o coliziune (foarte rară) se alege altul
    for (let attempt = 0; attempt < 5; attempt++) {
      const inserted = await this.db.query<AuditedRow>(
        'INSERT INTO audited_ballots (code, election_id, ciphertexts, secrets) VALUES ($1, $2, $3, $4) ON CONFLICT (code) DO NOTHING RETURNING *',
        [newAuditCode(), id, JSON.stringify(input.ciphertexts), JSON.stringify(input.secrets)],
      )
      if (inserted.rows[0]) return toAudited(inserted.rows[0])
    }
    throw new ConflictException('Nu s-a putut alege un cod; încearcă din nou')
  }

  async get(id: string, code: string): Promise<AuditedBallot> {
    const normalized = normalizeAuditCode(code)
    if (!normalized) throw bad('Codul de audit are 8 caractere (litere și cifre)')
    const { rows } = await this.db.query<AuditedRow>('SELECT * FROM audited_ballots WHERE election_id = $1 AND code = $2', [id, normalized])
    if (!rows[0]) throw new NotFoundException('Nu există un buletin auditat cu acest cod')
    return toAudited(rows[0])
  }
}
