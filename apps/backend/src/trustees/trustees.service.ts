// Trustees: autentificarea cu token-ul primit la crearea scrutinului și trimiterea cheii publice Yᵢ cu
// dovada Schnorr. La t-din-n, și rundele 2 și 3 ale generării distribuite a cheii: angajamentele și
// părțile criptate, apoi confirmarea (sau contestația verificabilă). Decriptarea parțială e în tally/.

import { ConflictException, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common'
import type { Election } from '@evoting/api'
import {
  checkComplaint,
  checkDealing,
  combinePublicKeys,
  matchesCommitment,
  verificationKey,
  verifyTrusteeKey,
  type DkgComplaint,
  type DkgDealing,
  type DkgParticipant,
  type TrusteePublicKey,
} from '@evoting/crypto'
import { AuditService } from '../audit/audit.service.js'
import { sha256 } from '../common/security.js'
import { bad, obj } from '../common/validate.js'
import { Database, type Queryable } from '../db/database.service.js'
import { ElectionsRepository } from '../elections/elections.repository.js'

export interface TrusteeRow {
  id: string
  name: string
  public_key_share: string | null
  key_commitment: string | null
  verification_key: string | null
}

interface DkgRow {
  id: string
  public_key_share: string | null
  dkg_commitments: string[] | null
  dkg_shares: { to: string; value: string }[] | null
  dkg_confirmed_at: Date | null
}

@Injectable()
export class TrusteesService {
  constructor(
    private readonly db: Database,
    private readonly elections: ElectionsRepository,
    private readonly audit: AuditService,
  ) {}

  /** Serverul păstrează doar SHA-256(token); token-ul în clar a fost afișat o singură dată comisiei. */
  async byToken(client: Queryable, electionId: string, token: string | null): Promise<TrusteeRow> {
    if (!token) throw new UnauthorizedException('Lipsește token-ul de trustee')
    const { rows } = await client.query<TrusteeRow>(
      'SELECT id, name, public_key_share, key_commitment, verification_key FROM trustees WHERE election_id = $1 AND token_hash = $2',
      [electionId, sha256(token)],
    )
    if (!rows[0]) throw new UnauthorizedException('Token de trustee invalid pentru acest scrutin')
    return rows[0]
  }

  /**
   * Protocolul 2, pasul întâi (A4): trustee-ul publică angajamentul cheii, H(domeniu ‖ scrutin ‖ trustee ‖ Yᵢ ‖ dovada).
   * Cheia însăși se trimite abia după ce toți și-au publicat angajamentul, deci nimeni nu-și poate alege cheia
   * după ce le-a văzut pe ale celorlalți.
   */
  async commitKey(id: string, token: string | null, body: unknown): Promise<Election> {
    const input = obj(body, 'angajamentul') as { trusteeId?: unknown; commitment?: unknown }
    await this.db.transaction(async (client) => {
      const e = await this.elections.lock(client, id)
      const trustee = await this.byToken(client, id, token)
      if (input.trusteeId !== undefined && input.trusteeId !== trustee.id) throw new ForbiddenException('Token-ul aparține altui trustee')
      if (e.protocol_version < 2) throw new ConflictException('Scrutinul folosește protocolul vechi: cheia se trimite direct')
      if (e.status !== 'draft') throw new ConflictException('Angajamentele se trimit doar în configurare')
      if (trustee.key_commitment) throw new ConflictException('Trustee-ul și-a publicat deja angajamentul cheii')
      const commitment = typeof input.commitment === 'string' ? input.commitment.toLowerCase() : ''
      if (!/^[0-9a-f]{64}$/.test(commitment)) throw bad('Angajamentul e un hash SHA-256 (64 de caractere hex)')
      await client.query('UPDATE trustees SET key_commitment = $2, committed_at = now() WHERE id = $1', [trustee.id, commitment])
      await this.audit.log(`trustee:${trustee.id}`, 'trustee.commit', id, { commitment }, client)
    })
    return this.elections.get(id)
  }

  /**
   * Trustee-ul trimite Yᵢ și dovada Schnorr; când sunt toate, se publică Y = ΣYᵢ. La protocolul 2, doar după ce
   * toți trustees și-au publicat angajamentul, iar cheia trebuie să corespundă angajamentului ei.
   */
  async submitKey(id: string, token: string | null, body: unknown): Promise<Election> {
    const key = obj(body, 'cheia') as Partial<TrusteePublicKey>
    await this.db.transaction(async (client) => {
      const e = await this.elections.lock(client, id)
      const trustee = await this.byToken(client, id, token)
      if (key.trusteeId !== trustee.id) throw new ForbiddenException('Token-ul aparține altui trustee')
      if (e.status !== 'draft') throw new ConflictException('Cheile se trimit doar în configurare')
      if (trustee.public_key_share) throw new ConflictException('Trustee-ul și-a trimis deja cheia')
      if (!verifyTrusteeKey(id, key as TrusteePublicKey)) throw bad('Dovada Schnorr a cheii nu e validă')
      if (e.protocol_version >= 2) {
        const waiting = await client.query<{ name: string }>('SELECT name FROM trustees WHERE election_id = $1 AND key_commitment IS NULL ORDER BY position', [
          id,
        ])
        if (waiting.rowCount) {
          throw new ConflictException(
            `Cheia se trimite după ce toți trustees și-au publicat angajamentul; mai lipsește de la ${waiting.rows.map((r) => r.name).join(', ')}`,
          )
        }
        if (!matchesCommitment(id, key as TrusteePublicKey, trustee.key_commitment)) throw bad('Cheia nu corespunde angajamentului publicat înainte')
      }
      await client.query('UPDATE trustees SET public_key_share = $2, key_proof = $3 WHERE id = $1', [trustee.id, key.publicKeyShare, JSON.stringify(key.proof)])
      const all = await client.query<{ public_key_share: string | null }>('SELECT public_key_share FROM trustees WHERE election_id = $1 ORDER BY position', [
        id,
      ])
      if (all.rows.every((t) => t.public_key_share)) {
        const publicKey = combinePublicKeys(all.rows.map((t) => t.public_key_share!))
        await client.query('UPDATE elections SET public_key = $2 WHERE id = $1', [id, publicKey])
        await this.audit.log('server', 'election.public_key', id, { publicKey }, client)
      }
      await this.audit.log(`trustee:${trustee.id}`, 'trustee.key', id, { publicKeyShare: key.publicKeyShare }, client)
    })
    return this.elections.get(id)
  }

  /** Trustees scrutinului în ordinea indicilor 1…n, cu tot ce au publicat în generarea distribuită. */
  private async dkgState(client: Queryable, id: string) {
    const { rows } = await client.query<DkgRow>(
      'SELECT id, public_key_share, dkg_commitments, dkg_shares, dkg_confirmed_at FROM trustees WHERE election_id = $1 ORDER BY position',
      [id],
    )
    const participants: DkgParticipant[] = rows.map((r, k) => ({ trusteeId: r.id, index: k + 1, publicKeyShare: r.public_key_share ?? '' }))
    const dealing = (r: DkgRow): DkgDealing => ({ trusteeId: r.id, commitments: r.dkg_commitments!, shares: r.dkg_shares! })
    return { rows, participants, dealing }
  }

  /** t-din-n, runda a doua: după toate cheile Yᵢ, fiecare trustee publică angajamentele și părțile criptate. */
  async submitDealing(id: string, token: string | null, body: unknown): Promise<Election> {
    const input = obj(body, 'părțile cheii') as Partial<DkgDealing>
    await this.db.transaction(async (client) => {
      const e = await this.elections.lock(client, id)
      const trustee = await this.byToken(client, id, token)
      if (input.trusteeId !== undefined && input.trusteeId !== trustee.id) throw new ForbiddenException('Token-ul aparține altui trustee')
      if (e.status !== 'draft') throw new ConflictException('Părțile cheii se trimit doar în configurare')
      if (e.threshold === null) throw new ConflictException('Scrutinul nu are prag t-din-n: decriptarea îi cere pe toți trustees')
      const { rows, participants } = await this.dkgState(client, id)
      if (rows.some((r) => !r.public_key_share)) throw new ConflictException('Părțile se trimit după ce toți trustees și-au trimis cheia')
      const me = rows.find((r) => r.id === trustee.id)!
      if (me.dkg_commitments) throw new ConflictException('Trustee-ul și-a trimis deja părțile')
      const dealing: DkgDealing = { trusteeId: trustee.id, commitments: input.commitments as string[], shares: input.shares as DkgDealing['shares'] }
      const problem = checkDealing(
        dealing,
        e.threshold,
        participants.find((p) => p.trusteeId === trustee.id)!,
        participants,
      )
      if (problem) throw bad(`Părți respinse: ${problem}`)
      await client.query('UPDATE trustees SET dkg_commitments = $2, dkg_shares = $3 WHERE id = $1', [
        trustee.id,
        JSON.stringify(dealing.commitments),
        JSON.stringify(dealing.shares),
      ])
      await this.audit.log(`trustee:${trustee.id}`, 'trustee.dealing', id, { commitments: dealing.commitments.length }, client)
    })
    return this.elections.get(id)
  }

  /**
   * t-din-n, runda a treia: trustee-ul confirmă că părțile primite corespund angajamentelor, sau depune o
   * contestație cu cheia comună dezvăluită. Contestația întemeiată anulează partea greșită (dealer-ul o
   * retrimite) și toate confirmările; cea nefondată e refuzată. După ultima confirmare se publică Y'ⱼ.
   */
  async confirmShares(id: string, token: string | null, body: unknown): Promise<Election> {
    const input = obj(body, 'confirmarea') as { ok?: unknown; complaint?: DkgComplaint }
    await this.db.transaction(async (client) => {
      const e = await this.elections.lock(client, id)
      const trustee = await this.byToken(client, id, token)
      if (e.status !== 'draft') throw new ConflictException('Părțile se confirmă doar în configurare')
      if (e.threshold === null) throw new ConflictException('Scrutinul nu are prag t-din-n')
      const { rows, participants, dealing } = await this.dkgState(client, id)
      if (rows.some((r) => !r.dkg_commitments)) throw new ConflictException('Confirmarea vine după ce toți trustees și-au trimis părțile')
      const me = participants.find((p) => p.trusteeId === trustee.id)!

      if (input.complaint !== undefined) {
        const c = obj(input.complaint, 'contestația') as unknown as DkgComplaint
        const accused = rows.find((r) => r.id === c.against)
        if (!accused) throw bad('Contestația privește un trustee necunoscut')
        const verdict = checkComplaint(
          id,
          me,
          participants.find((p) => p.trusteeId === accused.id)!,
          dealing(accused),
          c,
        )
        if (!verdict.justified) throw bad(`Contestație respinsă: ${verdict.reason}`)
        await client.query('UPDATE trustees SET dkg_commitments = NULL, dkg_shares = NULL WHERE id = $1', [accused.id])
        await client.query('UPDATE trustees SET dkg_confirmed_at = NULL, verification_key = NULL WHERE election_id = $1', [id])
        await this.audit.log(`trustee:${trustee.id}`, 'trustee.complaint', id, { against: accused.id, reason: verdict.reason, sharedKey: c.sharedKey }, client)
        return
      }
      if (input.ok !== true) throw bad('Se așteaptă { ok: true } sau { complaint }')
      await client.query('UPDATE trustees SET dkg_confirmed_at = now() WHERE id = $1 AND dkg_confirmed_at IS NULL', [trustee.id])
      await this.audit.log(`trustee:${trustee.id}`, 'trustee.confirm', id, null, client)
      const confirmed = rows.filter((r) => r.dkg_confirmed_at || r.id === trustee.id).length
      if (confirmed === rows.length) {
        const dealings = rows.map(dealing)
        for (const p of participants) {
          await client.query('UPDATE trustees SET verification_key = $2 WHERE id = $1', [p.trusteeId, verificationKey(dealings, p.index)])
        }
        await this.audit.log('server', 'election.dkg_complete', id, { threshold: e.threshold }, client)
      }
    })
    return this.elections.get(id)
  }
}
