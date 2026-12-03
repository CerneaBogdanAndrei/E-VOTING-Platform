// Numărarea: fiecare trustee trimite decriptarea parțială a agregatului, cu dovezi.
// După ultimul (sau, la t-din-n, după primii t), serverul combină decriptările, află totalurile
// și publică rezultatul.

import { ConflictException, Injectable } from '@nestjs/common'
import type { Election } from '@evoting/api'
import { combinePartialDecryptions, lagrangeCoefficients, verifyPartialDecryption, type Ciphertext, type PartialDecryption } from '@evoting/crypto'
import { AuditService } from '../audit/audit.service.js'
import { bad, obj } from '../common/validate.js'
import { Database, type Queryable } from '../db/database.service.js'
import { ElectionsRepository } from '../elections/elections.repository.js'
import { TrusteesService } from '../trustees/trustees.service.js'

@Injectable()
export class TallyService {
  constructor(
    private readonly db: Database,
    private readonly elections: ElectionsRepository,
    private readonly trustees: TrusteesService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Un trustee trimite Dᵢⱼ = xᵢAⱼ cu dovezile. Când le au toți, serverul
   * combină decriptările, află totalurile prin baby-step giant-step și publică rezultatul.
   */
  async submitPartial(electionId: string, token: string | null, body: unknown): Promise<Election> {
    const input = obj(body, 'decriptarea parțială') as Partial<PartialDecryption>
    await this.db.transaction(async (client) => {
      const e = await this.elections.lock(client, electionId)
      const trustee = await this.trustees.byToken(client, electionId, token)
      if (e.status !== 'closed' || !e.aggregate) throw new ConflictException('Decriptarea se face după închiderea votului, înainte de publicarea rezultatului')
      if (input.trusteeId !== undefined && input.trusteeId !== trustee.id) throw bad('Decriptarea e trimisă pentru alt trustee')
      const partial: PartialDecryption = { trusteeId: trustee.id, shares: input.shares as string[], proofs: input.proofs as PartialDecryption['proofs'] }
      // n-din-n: xᵢ, verificat față de Yᵢ; t-din-n: x'ⱼ, verificat față de cheia de verificare Y'ⱼ
      const key = e.threshold === null ? trustee.public_key_share! : trustee.verification_key!
      const check = verifyPartialDecryption(electionId, key, e.aggregate, partial)
      if (!check.ok) throw bad(`Decriptare respinsă: ${check.reason}`)
      const inserted = await client.query(
        'INSERT INTO partial_decryptions (election_id, trustee_id, shares, proofs) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING',
        [electionId, trustee.id, JSON.stringify(partial.shares), JSON.stringify(partial.proofs)],
      )
      if (!inserted.rowCount) throw new ConflictException('Decriptarea parțială a fost deja trimisă')
      await this.audit.log(`trustee:${trustee.id}`, 'tally.partial', electionId, null, client)

      const trustees = await client.query<{ id: string }>('SELECT id FROM trustees WHERE election_id = $1 ORDER BY position', [electionId])
      const partials = await client.query<{ trustee_id: string; shares: string[]; proofs: PartialDecryption['proofs'] }>(
        'SELECT trustee_id, shares, proofs FROM partial_decryptions WHERE election_id = $1',
        [electionId],
      )
      if (partials.rowCount !== (e.threshold ?? trustees.rowCount)) return

      await this.publishResult(client, electionId, e.aggregate, trustees.rows, partials.rows, e.threshold !== null, e.allow_revote)
    })
    return this.elections.get(electionId)
  }

  /**
   * După ultima decriptare parțială necesară: totalurile, rândul din `results` și starea `tallied`.
   * La t-din-n, decriptările celor t trustees se combină cu coeficienții Lagrange ai indicilor lor.
   */
  private async publishResult(
    client: Queryable,
    electionId: string,
    aggregate: Ciphertext[],
    trustees: { id: string }[],
    partials: { trustee_id: string; shares: string[]; proofs: PartialDecryption['proofs'] }[],
    threshold: boolean,
    revote: boolean,
  ) {
    const submitted = trustees.map((t, k) => ({ index: k + 1, p: partials.find((x) => x.trustee_id === t.id) })).filter((x) => x.p)
    const ordered = submitted.map(({ p }) => ({ trusteeId: p!.trustee_id, shares: p!.shares, proofs: p!.proofs }))
    // buletinele numărate: cu revotul, câte un credential (ultimul lui vot); altfel toate
    const ballots = Number(
      (
        await client.query<{ n: string }>(`SELECT ${revote ? 'count(DISTINCT credential_pubkey)' : 'count(*)'} AS n FROM ballots WHERE election_id = $1`, [
          electionId,
        ])
      ).rows[0].n,
    )
    const coefficients = threshold ? lagrangeCoefficients(submitted.map((x) => x.index)) : undefined
    const counts = combinePartialDecryptions(aggregate, ordered, ballots, coefficients)
    const candidates = await client.query<{ id: string; position: number }>('SELECT id, position FROM candidates WHERE election_id = $1 ORDER BY position', [
      electionId,
    ])
    const result = candidates.rows.map((c) => ({ candidateId: c.id, votes: counts[c.position] }))
    await client.query('INSERT INTO results (election_id, counts, total_ballots) VALUES ($1, $2, $3)', [electionId, JSON.stringify(result), ballots])
    await client.query("UPDATE elections SET status = 'tallied' WHERE id = $1", [electionId])
    await this.audit.log('server', 'tally.result', electionId, { counts: result, totalBallots: ballots }, client)
  }
}
