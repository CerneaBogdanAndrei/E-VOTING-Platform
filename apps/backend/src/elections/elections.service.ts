// Acțiunile comisiei asupra unui scrutin: creare, modificare și ștergere (în configurare),
// importul și scoaterea eligibililor, deschiderea și închiderea votului (cu publicarea agregatului).

import { ConflictException, Inject, Injectable, Logger } from '@nestjs/common'
import {
  ApiError,
  DEFAULT_QUORUM,
  parseCnpList,
  parseQuorum,
  plural,
  type Quorum,
  type AdminIdentity,
  type BoardEntry,
  type CreateElectionInput,
  type CreatedElection,
  type Election,
  type EligibleImportResult,
  type EligibleRemoveResult,
  type UpdateElectionInput,
} from '@evoting/api'
import { cnpHmac, computeAggregate } from '@evoting/crypto'
import { adminActor } from '../admin/admin.guard.js'
import { AuditService } from '../audit/audit.service.js'
import { randomToken, sha256 } from '../common/security.js'
import { arr, bad, isoDate, obj, str } from '../common/validate.js'
import { CONFIG, type AppConfig } from '../config.js'
import { Database, type Queryable } from '../db/database.service.js'
import { candidateRows, slug } from './election.rows.js'
import { ElectionsRepository } from './elections.repository.js'

const IMPORT_CHUNK = 1000
const MAX_INVALID_REPORTED = 1000

function parseCandidates(value: unknown) {
  const candidates = arr(value, 'Candidații', { max: 50 }).map((c, i) => {
    const o = obj(c, `Candidatul ${i + 1}`)
    return {
      name: str(o.name, `Numele candidatului ${i + 1}`, { max: 120 }),
      description: str(o.description ?? '', 'Descrierea', { max: 300, allowEmpty: true }),
    }
  })
  if (candidates.length < 2) throw bad('Sunt necesari cel puțin doi candidați')
  return candidates
}

/** Cvorumul primit de la comisie, cu eroarea 400 a serverului. */
function quorumOf(value: unknown): Quorum {
  try {
    return parseQuorum(value)
  } catch (err) {
    throw bad(err instanceof ApiError ? err.message : 'Cvorum invalid')
  }
}

@Injectable()
export class ElectionsService {
  private readonly logger = new Logger('Elections')

  constructor(
    private readonly db: Database,
    private readonly elections: ElectionsRepository,
    private readonly audit: AuditService,
    @Inject(CONFIG) private readonly config: AppConfig,
  ) {}

  /** Validează cererea, creează scrutinul, candidații și trustees; token-urile se întorc în clar o singură dată. */
  async create(body: unknown, by: AdminIdentity): Promise<CreatedElection> {
    const input = obj(body, 'scrutin') as Partial<CreateElectionInput>
    const title = str(input.title, 'Titlul', { max: 200 })
    const opensAt = isoDate(input.opensAt, 'Deschiderea')
    const closesAt = isoDate(input.closesAt, 'Închiderea')
    if (closesAt <= opensAt) throw bad('Închiderea trebuie să fie după deschidere')
    const candidates = parseCandidates(input.candidates)
    const trustees = arr(input.trustees, 'Trustees', { max: 10 }).map((t, i) => ({
      name: str(obj(t, `Trustee ${i + 1}`).name, `Numele trustee-ului ${i + 1}`, { max: 120 }),
    }))
    if (trustees.length < 1) throw bad('Este necesar cel puțin un trustee')
    const allowBlank = input.allowBlank === true
    const requireNfc = input.requireNfc === true
    const quorum = input.quorum === undefined ? DEFAULT_QUORUM : quorumOf(input.quorum)

    const id = `${slug(title)}-${randomToken(3)}`
    const tokens = trustees.map((t, i) => ({ trusteeId: `${id}-t${i + 1}`, name: t.name, token: randomToken() }))
    await this.db.transaction(async (client) => {
      await client.query(
        'INSERT INTO elections (id, title, opens_at, closes_at, require_nfc, quorum_numerator, quorum_denominator) VALUES ($1, $2, $3, $4, $5, $6, $7)',
        [id, title, opensAt, closesAt, requireNfc, quorum.numerator, quorum.denominator],
      )
      await this.insertCandidates(client, id, candidates, allowBlank)
      for (const [i, t] of tokens.entries()) {
        // doar hash-ul token-ului intră în bază
        await client.query('INSERT INTO trustees (id, election_id, name, position, token_hash) VALUES ($1, $2, $3, $4, $5)', [
          t.trusteeId,
          id,
          t.name,
          i,
          sha256(t.token),
        ])
      }
      await this.audit.log(
        adminActor(by),
        'election.create',
        id,
        { title, candidates: candidates.length, allowBlank, requireNfc, quorum, trustees: trustees.length },
        client,
      )
    })
    return { election: await this.elections.get(id), trusteeTokens: tokens }
  }

  private async insertCandidates(client: Queryable, id: string, candidates: { name: string; description: string }[], allowBlank: boolean) {
    for (const c of candidateRows(id, candidates, allowBlank)) {
      await client.query('INSERT INTO candidates (id, election_id, name, description, position, kind) VALUES ($1, $2, $3, $4, $5, $6)', [
        c.id,
        id,
        c.name,
        c.description,
        c.position,
        c.kind,
      ])
    }
  }

  /** Doar în `draft`: titlul, intervalul, candidații, votul alb, „doar NFC” și cvorumul. Trustees rămân (au token-uri emise). */
  async update(id: string, body: unknown, by: AdminIdentity): Promise<Election> {
    const input = obj(body, 'scrutin') as UpdateElectionInput
    await this.db.transaction(async (client) => {
      const e = await this.elections.lock(client, id)
      if (e.status !== 'draft') throw new ConflictException('Scrutinul se poate modifica doar în configurare')
      const title = input.title === undefined ? undefined : str(input.title, 'Titlul', { max: 200 })
      const opensAt = input.opensAt === undefined ? e.opens_at : isoDate(input.opensAt, 'Deschiderea')
      const closesAt = input.closesAt === undefined ? e.closes_at : isoDate(input.closesAt, 'Închiderea')
      if (closesAt <= opensAt) throw bad('Închiderea trebuie să fie după deschidere')
      const requireNfc = input.requireNfc === undefined ? null : input.requireNfc === true
      const quorum = input.quorum === undefined ? null : quorumOf(input.quorum)
      await client.query(
        `UPDATE elections SET title = COALESCE($2, title), opens_at = $3, closes_at = $4, require_nfc = COALESCE($5, require_nfc),
           quorum_numerator = COALESCE($6, quorum_numerator), quorum_denominator = COALESCE($7, quorum_denominator) WHERE id = $1`,
        [id, title ?? null, opensAt, closesAt, requireNfc, quorum?.numerator ?? null, quorum?.denominator ?? null],
      )
      if (input.candidates !== undefined || input.allowBlank !== undefined) {
        const current = await client.query<{ name: string; description: string; kind: string }>(
          'SELECT name, description, kind FROM candidates WHERE election_id = $1 ORDER BY position',
          [id],
        )
        const candidates = input.candidates === undefined ? current.rows.filter((c) => c.kind === 'candidate') : parseCandidates(input.candidates)
        const allowBlank = input.allowBlank === undefined ? current.rows.some((c) => c.kind === 'blank') : input.allowBlank === true
        await client.query('DELETE FROM candidates WHERE election_id = $1', [id])
        await this.insertCandidates(client, id, candidates, allowBlank)
      }
      await this.audit.log(adminActor(by), 'election.update', id, { fields: Object.keys(input) }, client)
    })
    return this.elections.get(id)
  }

  /** Doar în `draft`: șterge scrutinul și tot ce ține de el. Jurnalul rămâne, cu election_id gol. */
  async remove(id: string, by: AdminIdentity): Promise<void> {
    await this.db.transaction(async (client) => {
      const e = await this.elections.lock(client, id)
      if (e.status !== 'draft') throw new ConflictException('Se pot șterge doar scrutinele în configurare')
      const { rows } = await client.query<{ title: string }>('SELECT title FROM elections WHERE id = $1', [id])
      for (const table of ['registrations', 'eligible_voters', 'trustees', 'candidates', 'auth_challenges']) {
        await client.query(`DELETE FROM ${table} WHERE election_id = $1`, [id])
      }
      await client.query('UPDATE audit_log SET election_id = NULL WHERE election_id = $1', [id])
      await client.query('DELETE FROM elections WHERE id = $1', [id])
      await this.audit.log(adminActor(by), 'election.delete', null, { id, title: rows[0]?.title }, client)
    })
  }

  /**
   * CSV-ul cu CNP-uri transformat în HMAC-uri. CNP-urile în clar nu se salvează și nu se loghează;
   * pentru liniile invalide, în răspuns apare doar numărul liniei și o mască, ca un CNP greșit să nu ajungă în loguri.
   */
  private hmacsFromCsv(csv: unknown): { hmacs: string[]; invalid: { line: number; value: string }[] } {
    if (typeof csv !== 'string') throw bad('Se așteaptă un fișier CSV (Content-Type: text/csv)')
    const { valid, invalid } = parseCnpList(csv)
    return {
      hmacs: valid.map((cnp) => cnpHmac(this.config.cnpHmacKey, cnp)),
      invalid: invalid
        .slice(0, MAX_INVALID_REPORTED)
        .map(({ line, value }) => ({ line, value: value.length > 4 ? `${value.slice(0, 2)}…${value.slice(-2)}` : '…' })),
    }
  }

  /** CSV cu un CNP pe linie; în bază intră doar HMAC(CNP). */
  async importEligible(id: string, csv: unknown, by: AdminIdentity): Promise<EligibleImportResult> {
    const { hmacs, invalid } = this.hmacsFromCsv(csv)
    const result: EligibleImportResult = { imported: 0, duplicates: 0, invalid }
    await this.db.transaction(async (client) => {
      const e = await this.elections.lock(client, id)
      if (e.status !== 'draft' && e.status !== 'open') throw new ConflictException('Lista se poate completa doar înainte de închiderea votului')
      const unique = [...new Set(hmacs)]
      result.duplicates += hmacs.length - unique.length
      for (let k = 0; k < unique.length; k += IMPORT_CHUNK) {
        const chunk = unique.slice(k, k + IMPORT_CHUNK)
        const { rowCount } = await client.query('INSERT INTO eligible_voters (election_id, cnp_hmac) SELECT $1, unnest($2::text[]) ON CONFLICT DO NOTHING', [
          id,
          chunk,
        ])
        result.imported += rowCount ?? 0
        result.duplicates += chunk.length - (rowCount ?? 0)
      }
      await this.audit.log(
        adminActor(by),
        'eligible.import',
        id,
        { imported: result.imported, duplicates: result.duplicates, invalid: result.invalid.length },
        client,
      )
    })
    return result
  }

  /**
   * Scoate CNP-uri din listă (o persoană adăugată din greșeală, un student retras), în configurare sau
   * cu votul deschis. Dacă persoana s-a înregistrat, dar n-a votat, înregistrarea (și provocările ei) se șterg
   * și ele, deci credentialul nu mai poate vota. Cine a votat deja rămâne: votul de pe board nu se scoate.
   */
  async removeEligible(id: string, csv: unknown, by: AdminIdentity): Promise<EligibleRemoveResult> {
    const { hmacs, invalid } = this.hmacsFromCsv(csv)
    const unique = [...new Set(hmacs)]
    const result: EligibleRemoveResult = { removed: 0, registrationsRemoved: 0, notFound: 0, voted: 0, invalid }
    await this.db.transaction(async (client) => {
      const e = await this.elections.lock(client, id)
      if (e.status !== 'draft' && e.status !== 'open') throw new ConflictException('Lista se poate modifica doar înainte de închiderea votului')
      const voted = await client.query<{ cnp_hmac: string }>(
        `SELECT r.cnp_hmac FROM registrations r
         JOIN ballots b ON b.election_id = r.election_id AND b.credential_pubkey = r.credential_pubkey
         WHERE r.election_id = $1 AND r.cnp_hmac = ANY($2::text[])`,
        [id, unique],
      )
      const keep = new Set(voted.rows.map((r) => r.cnp_hmac))
      const remove = unique.filter((h) => !keep.has(h))
      await client.query(
        `DELETE FROM auth_challenges c USING registrations r
         WHERE c.election_id = $1 AND r.election_id = $1 AND r.credential_pubkey = c.credential_pubkey AND r.cnp_hmac = ANY($2::text[])`,
        [id, remove],
      )
      const regs = await client.query('DELETE FROM registrations WHERE election_id = $1 AND cnp_hmac = ANY($2::text[])', [id, remove])
      const removed = await client.query('DELETE FROM eligible_voters WHERE election_id = $1 AND cnp_hmac = ANY($2::text[])', [id, remove])
      result.voted = keep.size
      result.registrationsRemoved = regs.rowCount ?? 0
      result.removed = removed.rowCount ?? 0
      result.notFound = remove.length - result.removed
      // în jurnal: doar numerele, niciun CNP sau HMAC
      await this.audit.log(adminActor(by), 'eligible.remove', id, { ...result, invalid: invalid.length }, client)
    })
    return result
  }

  /** Deschiderea cere toate cheile trustees, o listă de eligibili nevidă și o dată de închidere încă în viitor. */
  async open(id: string, by: AdminIdentity): Promise<Election> {
    await this.db.transaction(async (client) => {
      const e = await this.elections.lock(client, id)
      if (e.status !== 'draft') throw new ConflictException('Scrutinul nu este în configurare')
      const missing = await client.query('SELECT 1 FROM trustees WHERE election_id = $1 AND public_key_share IS NULL', [id])
      const n = missing.rowCount ?? 0
      if (n) throw new ConflictException(n === 1 ? 'Lipsește cheia unui trustee' : `Lipsesc cheile de la ${plural(n, 'trustee', 'trustees')}`)
      const eligible = await client.query('SELECT 1 FROM eligible_voters WHERE election_id = $1 LIMIT 1', [id])
      if (!eligible.rowCount) throw new ConflictException('Lista alegătorilor eligibili este goală')
      if (e.closes_at.getTime() <= Date.now()) throw new ConflictException('Data închiderii a trecut deja; modifică intervalul scrutinului')
      await client.query("UPDATE elections SET status = 'open' WHERE id = $1", [id])
      await this.audit.log(adminActor(by), 'election.open', id, { publicKey: e.public_key }, client)
    })
    return this.elections.get(id)
  }

  /** La închidere, serverul calculează și publică criptotextele agregate per candidat. */
  async close(id: string, actor: string, extra: Record<string, unknown> = {}): Promise<Election> {
    await this.db.transaction(async (client) => {
      const e = await this.elections.lock(client, id)
      if (e.status !== 'open') throw new ConflictException('Scrutinul nu este deschis')
      const n = Number((await client.query<{ n: string }>('SELECT count(*) AS n FROM candidates WHERE election_id = $1', [id])).rows[0].n)
      const ballots = await client.query<{ ciphertexts: BoardEntry['ciphertexts'] }>('SELECT ciphertexts FROM ballots WHERE election_id = $1 ORDER BY seq', [
        id,
      ])
      const aggregate = computeAggregate(n, ballots.rows)
      await client.query("UPDATE elections SET status = 'closed', aggregate = $2 WHERE id = $1", [id, JSON.stringify(aggregate)])
      const head = await this.elections.head(id, client)
      await this.audit.log(actor, 'election.close', id, { ballots: ballots.rowCount, head: head.seq ? head : null, ...extra }, client)
    })
    return this.elections.get(id)
  }

  /**
   * Anularea (de exemplu o eroare descoperită în timpul votului): doar cu votul deschis sau închis, înainte de
   * rezultat. Nu se mai votează, nu se decriptează și nu se publică rezultat; board-ul și înregistrările rămân publice,
   * ca anularea să poată fi verificată. Motivul e obligatoriu și apare public și în jurnal. Starea nu se mai schimbă.
   */
  async cancel(id: string, body: unknown, by: AdminIdentity): Promise<Election> {
    const reason = str(obj(body, 'anularea').reason, 'Motivul anulării', { max: 500 })
    if (reason.length < 5) throw bad('Motivul anulării trebuie explicat (cel puțin 5 caractere)')
    await this.db.transaction(async (client) => {
      const e = await this.elections.lock(client, id)
      if (e.status !== 'open' && e.status !== 'closed') {
        throw new ConflictException(
          e.status === 'draft' ? 'Un scrutin în configurare nu se anulează: se modifică sau se șterge' : 'Scrutinul nu mai poate fi anulat',
        )
      }
      await client.query("UPDATE elections SET status = 'cancelled', cancelled_at = now(), cancel_reason = $2 WHERE id = $1", [id, reason])
      const head = await this.elections.head(id, client)
      await this.audit.log(adminActor(by), 'election.cancel', id, { reason, from: e.status, head: head.seq ? head : null }, client)
    })
    return this.elections.get(id)
  }

  /** Scrutinele deschise a căror dată de închidere a trecut; le închide serverul, nu comisia. */
  async closeExpired(): Promise<string[]> {
    const { rows } = await this.db.query<{ id: string }>("SELECT id FROM elections WHERE status = 'open' AND closes_at <= now()")
    const closed: string[] = []
    for (const r of rows) {
      try {
        await this.close(r.id, 'server', { automatic: true })
        closed.push(r.id)
      } catch (err) {
        // 409: altă instanță l-a închis între timp. Orice altă eroare apare în log, iar celelalte scrutine se închid în continuare.
        if (!(err instanceof ConflictException)) this.logger.warn(`scrutinul ${r.id} nu s-a putut închide automat: ${(err as Error).message}`)
      }
    }
    return closed
  }
}
