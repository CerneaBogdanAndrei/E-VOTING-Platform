// Acțiunile comisiei asupra unui scrutin: creare, modificare și ștergere (în configurare),
// importul și scoaterea eligibililor, deschiderea și închiderea votului (cu publicarea agregatului),
// lista celor care au votat electronic (pentru lista de la secție).

import { ConflictException, Inject, Injectable, Logger } from '@nestjs/common'
import {
  ApiError,
  buildBallot,
  contestsInput,
  DEFAULT_QUORUM,
  electronicVotersRefusal,
  parseCnpList,
  parseCnpRows,
  parseQuorum,
  parseThreshold,
  plural,
  type ActiveAuthenticationPolicy,
  type CandidateInput,
  type Quorum,
  type AdminIdentity,
  type BoardEntry,
  type CreateElectionInput,
  type CreatedElection,
  type Election,
  type ElectronicVotersResult,
  type EligibleImportResult,
  type EligibleRemoveResult,
  type UpdateElectionInput,
} from '@evoting/api'
import { cnpFingerprint, computeAggregate } from '@evoting/crypto'
import { adminActor } from '../admin/admin.guard.js'
import { AuditService } from '../audit/audit.service.js'
import { randomToken, sha256 } from '../common/security.js'
import { arr, bad, isoDate, obj, str } from '../common/validate.js'
import { CONFIG, type AppConfig } from '../config.js'
import { Database, type Queryable } from '../db/database.service.js'
import { TimestampsService } from '../timestamps/timestamps.service.js'
import { slug } from './election.rows.js'
import { purgeIdentity, PurgeRefused } from './purge.js'
import { ElectionsRepository } from './elections.repository.js'

const IMPORT_CHUNK = 1000
const MAX_INVALID_REPORTED = 1000

function parseCandidates(value: unknown): CandidateInput[] {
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

/** Erorile de validare din @evoting/api (ApiError 400) devin erorile 400 ale serverului. */
function validated<T>(fn: () => T, fallback: string): T {
  try {
    return fn()
  } catch (err) {
    throw bad(err instanceof ApiError ? err.message : fallback)
  }
}

/** Scrutinele de pe buletin cerute de comisie (`contests`), sau unul singur (`candidates`), cu candidații validați. */
function parseContests(input: Partial<CreateElectionInput>, title: string) {
  return validated(() => contestsInput(input as CreateElectionInput, title), 'Scrutine invalide').map((c) => ({
    title: c.title,
    candidates: parseCandidates(c.candidates),
  }))
}

/** Cvorumul primit de la comisie, cu eroarea 400 a serverului. */
function quorumOf(value: unknown): Quorum {
  try {
    return parseQuorum(value)
  } catch (err) {
    throw bad(err instanceof ApiError ? err.message : 'Cvorum invalid')
  }
}

/** Politica Active Authentication a unui scrutin „doar NFC”. */
function aaPolicy(value: unknown): ActiveAuthenticationPolicy {
  if (value !== 'if-available' && value !== 'required') throw bad('Politica Active Authentication e „if-available” sau „required”')
  return value
}

/** Liniile invalide din CSV, cu valoarea mascată, ca un CNP greșit să nu ajungă în loguri. */
function masked(invalid: { line: number; value: string }[]) {
  return invalid.slice(0, MAX_INVALID_REPORTED).map(({ line, value }) => ({ line, value: value.length > 4 ? `${value.slice(0, 2)}…${value.slice(-2)}` : '…' }))
}

@Injectable()
export class ElectionsService {
  private readonly logger = new Logger('Elections')

  constructor(
    private readonly db: Database,
    private readonly elections: ElectionsRepository,
    private readonly audit: AuditService,
    private readonly timestamps: TimestampsService,
    @Inject(CONFIG) private readonly config: AppConfig,
  ) {}

  /** Validează cererea, creează scrutinul, candidații și trustees; token-urile se întorc în clar o singură dată. */
  async create(body: unknown, by: AdminIdentity): Promise<CreatedElection> {
    const input = obj(body, 'scrutin') as Partial<CreateElectionInput>
    const title = str(input.title, 'Titlul', { max: 200 })
    const opensAt = isoDate(input.opensAt, 'Deschiderea')
    const closesAt = isoDate(input.closesAt, 'Închiderea')
    if (closesAt <= opensAt) throw bad('Închiderea trebuie să fie după deschidere')
    const contests = parseContests(input, title)
    const trustees = arr(input.trustees, 'Trustees', { max: 10 }).map((t, i) => ({
      name: str(obj(t, `Trustee ${i + 1}`).name, `Numele trustee-ului ${i + 1}`, { max: 120 }),
    }))
    if (trustees.length < 1) throw bad('Este necesar cel puțin un trustee')
    const allowBlank = input.allowBlank === true
    const requireNfc = input.requireNfc === true
    const activeAuthentication = input.activeAuthentication === undefined ? 'if-available' : aaPolicy(input.activeAuthentication)
    const allowRevote = input.allowRevote === true
    const quorum = input.quorum === undefined ? DEFAULT_QUORUM : quorumOf(input.quorum)
    const threshold = validated(() => parseThreshold(input.threshold, trustees.length), 'Prag invalid')

    const id = `${slug(title)}-${randomToken(3)}`
    const ballot = validated(() => buildBallot(id, contests, allowBlank), 'Candidați invalizi')
    const tokens = trustees.map((t, i) => ({ trusteeId: `${id}-t${i + 1}`, name: t.name, token: randomToken() }))
    await this.db.transaction(async (client) => {
      await client.query(
        `INSERT INTO elections (id, title, opens_at, closes_at, require_nfc, quorum_numerator, quorum_denominator, allow_revote, threshold, registrar_pubkey, active_auth)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [
          id,
          title,
          opensAt,
          closesAt,
          requireNfc,
          quorum.numerator,
          quorum.denominator,
          allowRevote,
          threshold,
          this.config.registrarPublicKey,
          activeAuthentication,
        ],
      )
      await this.insertBallot(client, id, ballot)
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
        {
          title,
          contests: contests.map((c) => c.title),
          candidates: ballot.candidates.length,
          allowBlank,
          requireNfc,
          activeAuthentication,
          quorum,
          allowRevote,
          threshold,
          trustees: trustees.length,
          registrarPublicKey: this.config.registrarPublicKey,
        },
        client,
      )
    })
    return { election: await this.elections.get(id), trusteeTokens: tokens }
  }

  /** Scrutinele de pe buletin, apoi opțiunile lor (cheia străină cere scrutinul înaintea candidaților). */
  private async insertBallot(client: Queryable, id: string, ballot: ReturnType<typeof buildBallot>) {
    for (const c of ballot.contests) {
      await client.query('INSERT INTO contests (id, election_id, title, position) VALUES ($1, $2, $3, $4)', [c.id, id, c.title, c.position])
    }
    for (const c of ballot.candidates) {
      await client.query('INSERT INTO candidates (id, election_id, name, description, position, kind, contest) VALUES ($1, $2, $3, $4, $5, $6, $7)', [
        c.id,
        id,
        c.name,
        c.description,
        c.position,
        c.kind,
        c.contest,
      ])
    }
  }

  /** Doar în `draft`: titlul, intervalul, scrutinele și candidații, votul alb, „doar NFC”, cvorumul și revotul. Trustees rămân (au token-uri emise). */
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
      const activeAuthentication = input.activeAuthentication === undefined ? null : aaPolicy(input.activeAuthentication)
      const quorum = input.quorum === undefined ? null : quorumOf(input.quorum)
      const allowRevote = input.allowRevote === undefined ? null : input.allowRevote === true
      await client.query(
        `UPDATE elections SET title = COALESCE($2, title), opens_at = $3, closes_at = $4, require_nfc = COALESCE($5, require_nfc),
           quorum_numerator = COALESCE($6, quorum_numerator), quorum_denominator = COALESCE($7, quorum_denominator),
           allow_revote = COALESCE($8, allow_revote), active_auth = COALESCE($9, active_auth) WHERE id = $1`,
        [id, title ?? null, opensAt, closesAt, requireNfc, quorum?.numerator ?? null, quorum?.denominator ?? null, allowRevote, activeAuthentication],
      )
      const finalTitle = title ?? (await client.query<{ title: string }>('SELECT title FROM elections WHERE id = $1', [id])).rows[0].title
      if (input.candidates !== undefined || input.contests !== undefined || input.allowBlank !== undefined) {
        const current = await client.query<{ name: string; description: string; kind: string; contest: number; title: string }>(
          `SELECT c.name, c.description, c.kind, c.contest, s.title FROM candidates c
           JOIN contests s ON s.election_id = c.election_id AND s.position = c.contest WHERE c.election_id = $1 ORDER BY c.position`,
          [id],
        )
        // scrutinele de acum, dacă cererea schimbă doar votul alb
        const existing: { title: string; candidates: CandidateInput[] }[] = []
        for (const c of current.rows) {
          existing[c.contest] ??= { title: c.title, candidates: [] }
          if (c.kind === 'candidate') existing[c.contest].candidates.push({ name: c.name, description: c.description })
        }
        const contests = input.candidates !== undefined || input.contests !== undefined ? parseContests(input, finalTitle) : existing
        const allowBlank = input.allowBlank === undefined ? current.rows.some((c) => c.kind === 'blank') : input.allowBlank === true
        const ballot = validated(() => buildBallot(id, contests, allowBlank), 'Candidați invalizi')
        await client.query('DELETE FROM candidates WHERE election_id = $1', [id])
        await client.query('DELETE FROM contests WHERE election_id = $1', [id])
        await this.insertBallot(client, id, ballot)
      } else if (title !== undefined) {
        // scrutinul unic de pe buletin poartă titlul scrutinului
        await client.query('UPDATE contests SET title = $2 WHERE election_id = $1 AND (SELECT count(*) FROM contests WHERE election_id = $1) = 1', [id, title])
      }
      await this.audit.log(adminActor(by), 'election.update', id, { fields: Object.keys(input) }, client)
    })
    return this.elections.get(id)
  }

  /** Doar în `draft`: șterge scrutinul și tot ce ține de el. Jurnalul (append-only) rămâne, cu ID-ul scrutinului șters. */
  async remove(id: string, by: AdminIdentity): Promise<void> {
    await this.db.transaction(async (client) => {
      const e = await this.elections.lock(client, id)
      if (e.status !== 'draft') throw new ConflictException('Se pot șterge doar scrutinele în configurare')
      const { rows } = await client.query<{ title: string }>('SELECT title FROM elections WHERE id = $1', [id])
      for (const table of ['registrations', 'eligible_voters', 'trustees', 'candidates', 'contests', 'auth_challenges']) {
        await client.query(`DELETE FROM ${table} WHERE election_id = $1`, [id])
      }
      await client.query('DELETE FROM elections WHERE id = $1', [id])
      await this.audit.log(adminActor(by), 'election.delete', null, { id, title: rows[0]?.title }, client)
    })
  }

  /**
   * CNP-urile valide din CSV. Nu se salvează și nu se loghează: în bază ajunge doar amprenta lor (`fingerprint`);
   * pentru liniile invalide, în răspuns apare doar numărul liniei și o mască, ca un CNP greșit să nu ajungă în loguri.
   */
  private cnpsFromCsv(csv: unknown): { cnps: string[]; invalid: { line: number; value: string }[] } {
    if (typeof csv !== 'string') throw bad('Se așteaptă un fișier CSV (Content-Type: text/csv)')
    const { valid, invalid } = parseCnpList(csv)
    return { cnps: valid, invalid: masked(invalid) }
  }

  /** Amprenta CNP-ului la acest scrutin: la protocolul 2, un pseudonim diferit la fiecare scrutin (packages/crypto). */
  private fingerprint(id: string, protocolVersion: number, cnp: string) {
    return cnpFingerprint(this.config.cnpHmacKey, { id, protocolVersion }, cnp)
  }

  /** CSV cu un CNP pe linie; în bază intră doar amprenta CNP-ului (pseudonimul lui la acest scrutin). */
  async importEligible(id: string, csv: unknown, by: AdminIdentity): Promise<EligibleImportResult> {
    const { cnps, invalid } = this.cnpsFromCsv(csv)
    const result: EligibleImportResult = { imported: 0, duplicates: 0, invalid }
    await this.db.transaction(async (client) => {
      const e = await this.elections.lock(client, id)
      if (e.status !== 'draft' && e.status !== 'open') throw new ConflictException('Lista se poate completa doar înainte de închiderea votului')
      const hmacs = cnps.map((cnp) => this.fingerprint(id, e.protocol_version, cnp))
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
    const { cnps, invalid } = this.cnpsFromCsv(csv)
    const result: EligibleRemoveResult = { removed: 0, registrationsRemoved: 0, notFound: 0, voted: 0, invalid }
    await this.db.transaction(async (client) => {
      const e = await this.elections.lock(client, id)
      if (e.status !== 'draft' && e.status !== 'open') throw new ConflictException('Lista se poate modifica doar înainte de închiderea votului')
      const unique = [...new Set(cnps.map((cnp) => this.fingerprint(id, e.protocol_version, cnp)))]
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

  /**
   * Cine a votat electronic, dintr-un CSV trimis de comisie (lista de la secție): votul electronic e un canal în plus,
   * iar cine l-a folosit e tăiat de pe lista de la secție. Doar după închiderea votului electronic, ca în timpul
   * votului nimeni să nu poată urmări cine a votat. Răspunsul spune doar cine a votat, niciodată cu cine; CNP-urile
   * nu se salvează, iar în jurnal intră doar numerele.
   */
  async electronicVoters(id: string, csv: unknown, by: AdminIdentity): Promise<ElectronicVotersResult> {
    if (typeof csv !== 'string') throw bad('Se așteaptă un fișier CSV (Content-Type: text/csv)')
    const { rows, invalid } = parseCnpRows(csv)
    return this.db.transaction(async (client) => {
      const e = await this.elections.lock(client, id, 'share')
      const refusal = electronicVotersRefusal(e.status)
      if (refusal) throw new ConflictException(refusal)
      if (e.purged_at)
        throw new ConflictException('Datele de identitate ale scrutinului au fost șterse după perioada de contestații: lista nu mai poate fi verificată')
      const hmacOf = new Map(rows.map(({ cnp }) => [cnp, this.fingerprint(id, e.protocol_version, cnp)]))
      const unique = [...new Set(hmacOf.values())]
      const voted = new Set<string>()
      for (let k = 0; k < unique.length; k += IMPORT_CHUNK) {
        const found = await client.query<{ cnp_hmac: string }>(
          `SELECT DISTINCT r.cnp_hmac FROM registrations r
           JOIN ballots b ON b.election_id = r.election_id AND b.credential_pubkey = r.credential_pubkey
           WHERE r.election_id = $1 AND r.cnp_hmac = ANY($2::text[])`,
          [id, unique.slice(k, k + IMPORT_CHUNK)],
        )
        for (const r of found.rows) voted.add(r.cnp_hmac)
      }
      const result: ElectronicVotersResult = {
        checked: unique.length,
        voted: voted.size,
        votedLines: rows.filter(({ cnp }) => voted.has(hmacOf.get(cnp)!)).map(({ line }) => line),
        invalid: masked(invalid),
      }
      await this.audit.log(adminActor(by), 'voters.electronic', id, { checked: result.checked, voted: result.voted, invalid: invalid.length }, client)
      return result
    })
  }

  /** Deschiderea cere toate cheile trustees, o listă de eligibili nevidă și o dată de închidere încă în viitor. */
  async open(id: string, by: AdminIdentity): Promise<Election> {
    await this.db.transaction(async (client) => {
      const e = await this.elections.lock(client, id)
      if (e.status !== 'draft') throw new ConflictException('Scrutinul nu este în configurare')
      const missing = await client.query('SELECT 1 FROM trustees WHERE election_id = $1 AND public_key_share IS NULL', [id])
      const n = missing.rowCount ?? 0
      if (n) throw new ConflictException(n === 1 ? 'Lipsește cheia unui trustee' : `Lipsesc cheile de la ${plural(n, 'trustee', 'trustees')}`)
      if (e.threshold !== null) {
        // t-din-n: toate împărțirile trimise și confirmate (rundele 2 și 3 ale generării distribuite)
        const pending = await client.query('SELECT 1 FROM trustees WHERE election_id = $1 AND (dkg_commitments IS NULL OR dkg_confirmed_at IS NULL)', [id])
        const p = pending.rowCount ?? 0
        if (p) throw new ConflictException(`Generarea distribuită a cheii nu e gata: ${plural(p, 'trustee', 'trustees')} n-au trimis sau confirmat părțile`)
      }
      const eligible = await client.query('SELECT 1 FROM eligible_voters WHERE election_id = $1 LIMIT 1', [id])
      if (!eligible.rowCount) throw new ConflictException('Lista alegătorilor eligibili este goală')
      if (e.closes_at.getTime() <= Date.now()) throw new ConflictException('Data închiderii a trecut deja; modifică intervalul scrutinului')
      await client.query("UPDATE elections SET status = 'open' WHERE id = $1", [id])
      await this.audit.log(adminActor(by), 'election.open', id, { publicKey: e.public_key }, client)
    })
    return this.elections.get(id)
  }

  /**
   * La închidere, serverul calculează și publică criptotextele agregate per candidat. La protocolul 2, amprenta
   * registrului de atunci primește, după COMMIT, marca de timp a autorității (TimestampsService).
   */
  async close(id: string, actor: string, extra: Record<string, unknown> = {}): Promise<Election> {
    await this.db.transaction(async (client) => {
      const e = await this.elections.lock(client, id)
      if (e.status !== 'open') throw new ConflictException('Scrutinul nu este deschis')
      const n = Number((await client.query<{ n: string }>('SELECT count(*) AS n FROM candidates WHERE election_id = $1', [id])).rows[0].n)
      // cu revotul, doar ultimul buletin al fiecărui credential; altfel toate (fiecare credential are unul)
      const ballots = await client.query<{ ciphertexts: BoardEntry['ciphertexts'] }>(
        e.allow_revote
          ? `SELECT ciphertexts FROM (SELECT DISTINCT ON (credential_pubkey) ciphertexts, seq FROM ballots WHERE election_id = $1
               ORDER BY credential_pubkey, seq DESC) last ORDER BY seq`
          : 'SELECT ciphertexts FROM ballots WHERE election_id = $1 ORDER BY seq',
        [id],
      )
      const aggregate = computeAggregate(n, ballots.rows)
      await client.query("UPDATE elections SET status = 'closed', aggregate = $2 WHERE id = $1", [id, JSON.stringify(aggregate)])
      const head = await this.elections.head(id, client)
      await this.audit.log(actor, 'election.close', id, { ballots: head.seq, counted: ballots.rowCount, head: head.seq ? head : null, ...extra }, client)
      await this.timestamps.prepare(client, id, head, e.protocol_version)
    })
    await this.timestamps.stamp(id)
    return this.elections.get(id)
  }

  /**
   * Anularea (de exemplu o eroare descoperită în timpul votului): doar cu votul deschis sau închis, înainte de
   * rezultat. Nu se mai votează, nu se decriptează și nu se publică rezultat; board-ul și înregistrările rămân publice,
   * ca anularea să poată fi verificată. Motivul e obligatoriu și apare public și în jurnal. Starea nu se mai schimbă.
   */
  async cancel(id: string, body: unknown, by: AdminIdentity, extra: Record<string, unknown> = {}): Promise<Election> {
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
      await this.audit.log(adminActor(by), 'election.cancel', id, { reason, from: e.status, head: head.seq ? head : null, ...extra }, client)
    })
    return this.elections.get(id)
  }

  /**
   * GDPR, limitarea stocării: după rezultat (sau anulare) și după perioada de contestații (PURGE_AFTER_HOURS), șterge
   * definitiv lista de eligibili și legătura persoană–credential. Registrul și tot ce se verifică public rămân.
   * Cererea repetă ID-ul scrutinului (`confirm`), ca ștergerea să nu se poată face dintr-o greșeală de clic.
   */
  async purge(id: string, body: unknown, by: AdminIdentity, extra: Record<string, unknown> = {}): Promise<Election> {
    const confirm = obj(body, 'confirmarea').confirm
    if (confirm !== id) throw bad('Ca să confirmi ștergerea definitivă, scrie ID-ul scrutinului')
    await this.db.transaction(async (client) => {
      await this.elections.lock(client, id)
      try {
        await purgeIdentity(client, id, { actor: adminActor(by), purgeAfterHours: this.config.purgeAfterHours, extra })
      } catch (err) {
        if (err instanceof PurgeRefused) throw new ConflictException(err.message)
        throw err
      }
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
