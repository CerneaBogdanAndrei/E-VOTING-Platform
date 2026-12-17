// Citirile din baza de date pentru scrutine (rutele publice) și blocarea rândului
// unui scrutin în tranzacții. Scrierile sunt în serviciile fiecărui modul.

import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { CONFIG, type AppConfig } from '../config.js'
import { purgeAvailableAt } from './purge.js'
import type {
  ActiveAuthenticationPolicy,
  AuditBundleResponse,
  BoardEntry,
  BoardHead,
  BoardPage,
  Contest,
  Election,
  ElectionResult,
  PublicRegistration,
  TallyInfo,
} from '@evoting/api'
import { genesisHash, normalizeTrackingCode, type ElectionParams } from '@evoting/crypto'
import { Database, type Queryable } from '../db/database.service.js'
import { readTimestamp } from '../timestamps/timestamps.service.js'
import {
  AUDIT_CHAIN_SQL,
  ELECTION_SELECT,
  toAuditEntry,
  toCandidate,
  toEntry,
  toPartial,
  toRegistration,
  toResult,
  type AuditRow,
  type BallotRow,
  type CandidateRow,
  type ElectionRow,
  type PartialRow,
  type RegistrationRow,
  type ResultRow,
} from './election.rows.js'

const REGISTRATIONS_SQL =
  'SELECT credential_pubkey, method, trust_level, registered_at, registrar_signature FROM registrations WHERE election_id = $1 ORDER BY id'
const PARTIALS_SQL =
  'SELECT p.trustee_id, p.shares, p.proofs FROM partial_decryptions p JOIN trustees t ON t.id = p.trustee_id WHERE p.election_id = $1 ORDER BY t.position'
const RESULT_SQL = 'SELECT counts, total_ballots, published_at FROM results WHERE election_id = $1'
const BOARD_SQL = 'SELECT * FROM ballots WHERE election_id = $1 ORDER BY seq'

export interface LockedElection {
  status: Election['status']
  opens_at: Date
  closes_at: Date
  public_key: string | null
  require_nfc: boolean
  active_auth: ActiveAuthenticationPolicy
  allow_revote: boolean
  threshold: number | null
  registrar_pubkey: string | null
  protocol_version: number
  purged_at: Date | null
  aggregate: TallyInfo['aggregate']
}

/** Parametrii de care depind criptarea și verificarea unui buletin, plus starea și intervalul. */
export interface ElectionParamsWithState extends ElectionParams {
  status: Election['status']
  opensAt: Date
  closesAt: Date
}

/** Ce trebuie știut despre un credential la primirea votului lui. */
export interface CastState {
  registered: boolean
  /** Semnătura autorității de înregistrare (null la scrutinele fără autoritate). */
  registrarSignature: string | null
  /** Câte voturi a trimis deja (mai mult de unul doar cu revotul permis). */
  votes: number
  /** Exact acest buletin (același hash) e deja pe board: o retrimitere, nu un vot nou. */
  duplicate: boolean
  last: BoardEntry | undefined
}

const TRUSTEES_SQL = `SELECT t.id, t.election_id, t.name, t.public_key_share, t.key_proof, t.key_commitment, t.dkg_commitments, t.dkg_shares,
    t.dkg_confirmed_at IS NOT NULL AS dkg_confirmed, t.verification_key,
    EXISTS (SELECT 1 FROM partial_decryptions p WHERE p.trustee_id = t.id) AS submitted
  FROM trustees t WHERE t.election_id = ANY($1) ORDER BY t.position`

@Injectable()
export class ElectionsRepository {
  constructor(
    private readonly db: Database,
    @Inject(CONFIG) private readonly config: AppConfig,
  ) {}

  /** Completează rândurile cu candidații și trustees, în două interogări pentru toate scrutinele. */
  private async hydrate(rows: ElectionRow[], client: Queryable = this.db): Promise<Election[]> {
    if (rows.length === 0) return []
    const ids = rows.map((r) => r.id)
    const candidates = await client.query<CandidateRow>(
      'SELECT id, election_id, name, description, position, kind, contest FROM candidates WHERE election_id = ANY($1) ORDER BY position',
      [ids],
    )
    const contests = await client.query<Contest & { election_id: string }>(
      'SELECT id, election_id, title, position FROM contests WHERE election_id = ANY($1) ORDER BY position',
      [ids],
    )
    const trustees = await client.query<{
      id: string
      election_id: string
      name: string
      public_key_share: string | null
      key_proof: Election['trustees'][number]['keyProof']
      key_commitment: string | null
      dkg_commitments: string[] | null
      dkg_shares: { to: string; value: string }[] | null
      dkg_confirmed: boolean
      verification_key: string | null
      submitted: boolean
    }>(TRUSTEES_SQL, [ids])
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      status: r.status,
      opensAt: r.opens_at.toISOString(),
      closesAt: r.closes_at.toISOString(),
      publicKey: r.public_key,
      requireNfc: r.require_nfc,
      activeAuthentication: r.active_auth,
      quorum: { numerator: r.quorum_numerator, denominator: r.quorum_denominator },
      cancellation: r.cancelled_at && r.cancel_reason ? { at: r.cancelled_at.toISOString(), reason: r.cancel_reason } : null,
      allowRevote: r.allow_revote,
      threshold: r.threshold,
      registrarPublicKey: r.registrar_pubkey,
      protocolVersion: r.protocol_version,
      purgedAt: r.purged_at?.toISOString() ?? null,
      purgeAvailableAt: purgeAvailableAt(r, this.config.purgeAfterHours)?.toISOString() ?? null,
      contests: contests.rows.filter((c) => c.election_id === r.id).map(({ id, title, position }) => ({ id, title, position })),
      candidates: candidates.rows.filter((c) => c.election_id === r.id).map(toCandidate),
      trustees: trustees.rows
        .filter((t) => t.election_id === r.id)
        .map((t) => ({
          id: t.id,
          name: t.name,
          publicKeyShare: t.public_key_share,
          keyProof: t.key_proof,
          keyCommitment: t.key_commitment,
          partialDecryptionSubmitted: t.submitted,
          dkg: t.dkg_commitments && t.dkg_shares ? { commitments: t.dkg_commitments, shares: t.dkg_shares } : null,
          dkgConfirmed: t.dkg_confirmed,
          verificationKey: t.verification_key,
        })),
      stats: { eligible: Number(r.eligible), registered: Number(r.registered), ballots: Number(r.ballots), voters: Number(r.voters) },
    }))
  }

  async list(): Promise<Election[]> {
    const { rows } = await this.db.query<ElectionRow>(`${ELECTION_SELECT} ORDER BY e.opens_at DESC`)
    return this.hydrate(rows)
  }

  async get(id: string, client: Queryable = this.db): Promise<Election> {
    const { rows } = await client.query<ElectionRow>(`${ELECTION_SELECT} WHERE e.id = $1`, [id])
    if (!rows[0]) throw new NotFoundException('Scrutinul nu există')
    return (await this.hydrate(rows, client))[0]
  }

  async exists(id: string) {
    const { rowCount } = await this.db.query('SELECT 1 FROM elections WHERE id = $1', [id])
    if (!rowCount) throw new NotFoundException('Scrutinul nu există')
  }

  /**
   * Blochează rândul scrutinului până la finalul tranzacției. `update` (implicit) e exclusiv: serializează
   * schimbările de stare și adăugările pe board. `share` lasă mai multe tranzacții `share` să ruleze deodată
   * (înregistrările unor persoane diferite), dar tot le serializează față de oricine ține `update`
   * (închiderea, scoaterea din listă, un vot), deci starea citită rămâne valabilă până la COMMIT.
   */
  async lock(client: Queryable, id: string, mode: 'update' | 'share' = 'update'): Promise<LockedElection> {
    const { rows } = await client.query<LockedElection>(
      `SELECT status, opens_at, closes_at, public_key, require_nfc, active_auth, allow_revote, threshold, registrar_pubkey, protocol_version, purged_at, aggregate
       FROM elections WHERE id = $1 FOR ${mode === 'share' ? 'SHARE' : 'UPDATE'}`,
      [id],
    )
    if (!rows[0]) throw new NotFoundException('Scrutinul nu există')
    return rows[0]
  }

  async params(id: string): Promise<ElectionParamsWithState> {
    const { rows } = await this.db.query<{ status: Election['status']; opens_at: Date; closes_at: Date; public_key: string | null; sizes: number[] }>(
      `SELECT status, opens_at, closes_at, public_key,
         ARRAY(SELECT count(*)::int FROM candidates c WHERE c.election_id = e.id GROUP BY c.contest ORDER BY c.contest) AS sizes
       FROM elections e WHERE id = $1`,
      [id],
    )
    if (!rows[0]) throw new NotFoundException('Scrutinul nu există')
    if (!rows[0].public_key) throw new ConflictException('Cheia scrutinului nu e încă publicată')
    const sizes = rows[0].sizes
    return {
      electionId: id,
      publicKey: rows[0].public_key,
      candidateCount: sizes.reduce((a, b) => a + b, 0),
      ...(sizes.length > 1 ? { contests: sizes } : {}),
      status: rows[0].status,
      opensAt: rows[0].opens_at,
      closesAt: rows[0].closes_at,
    }
  }

  // ───────────── board ─────────────

  async board(id: string): Promise<BoardEntry[]> {
    await this.exists(id)
    const { rows } = await this.db.query<BallotRow>(BOARD_SQL, [id])
    return rows.map(toEntry)
  }

  /** O pagină, cele mai noi intrări primele. */
  async boardPage(id: string, page: number, size: number): Promise<BoardPage> {
    await this.exists(id)
    const total = Number((await this.db.query<{ n: string }>('SELECT count(*) AS n FROM ballots WHERE election_id = $1', [id])).rows[0].n)
    const { rows } = await this.db.query<BallotRow>('SELECT * FROM ballots WHERE election_id = $1 ORDER BY seq DESC LIMIT $2 OFFSET $3', [
      id,
      size,
      (page - 1) * size,
    ])
    return { entries: rows.map(toEntry), total, page, size }
  }

  async findBallot(id: string, code: string): Promise<BoardEntry> {
    const { rows } = await this.db.query<BallotRow>('SELECT * FROM ballots WHERE election_id = $1 AND hash = $2', [id, normalizeTrackingCode(code)])
    if (!rows[0]) throw new NotFoundException('Niciun buletin cu acest cod de urmărire')
    return toEntry(rows[0])
  }

  /**
   * Ultima intrare votată de un credential (fără revot, singura). Board-ul e public cu tot cu credentialele,
   * deci căutarea nu dezvăluie nimic nou; aplicația își recuperează așa chitanța când răspunsul la vot s-a
   * pierdut pe drum, deși votul a ajuns pe board.
   */
  async findByCredential(id: string, credentialPubkey: string): Promise<BoardEntry> {
    const { rows } = await this.db.query<BallotRow>('SELECT * FROM ballots WHERE election_id = $1 AND credential_pubkey = $2 ORDER BY seq DESC LIMIT 1', [
      id,
      credentialPubkey.trim().toLowerCase(),
    ])
    if (!rows[0]) throw new NotFoundException('Acest credential nu a votat la acest scrutin')
    return toEntry(rows[0])
  }

  /**
   * Ce trebuie știut la primirea unui vot, citit după blocarea scrutinului: credentialul e înregistrat,
   * a votat deja, și ultima intrare de pe board (de care se leagă cea nouă). O singură interogare, nu trei:
   * cu o bază la distanță (Supabase), fiecare drum durează zeci de ms, iar cât timp scrutinul e blocat,
   * celelalte voturi așteaptă. Citirea se face într-o interogare separată de blocare, ca să vadă votul
   * pe care l-a adăugat tranzacția de dinainte (o interogare nouă vede tot ce s-a confirmat până la ea).
   */
  async castState(client: Queryable, id: string, credentialPubkey: string, ballotHash: string): Promise<CastState> {
    const { rows } = await client.query<{ registered: boolean; registrar_signature: string | null; votes: number; duplicate: boolean; last: BallotRow | null }>(
      `SELECT
         r.credential_pubkey IS NOT NULL AS registered, r.registrar_signature,
         (SELECT count(*)::int FROM ballots WHERE election_id = $1 AND credential_pubkey = $2) AS votes,
         EXISTS (SELECT 1 FROM ballots WHERE election_id = $1 AND credential_pubkey = $2 AND ballot_hash = $3) AS duplicate,
         (SELECT row_to_json(b) FROM (SELECT * FROM ballots WHERE election_id = $1 ORDER BY seq DESC LIMIT 1) b) AS last
       FROM (SELECT 1) AS one LEFT JOIN registrations r ON r.election_id = $1 AND r.credential_pubkey = $2`,
      [id, credentialPubkey, ballotHash],
    )
    const r = rows[0]
    return {
      registered: r.registered,
      registrarSignature: r.registrar_signature,
      votes: r.votes,
      duplicate: r.duplicate,
      last: r.last ? toEntry(r.last) : undefined,
    }
  }

  async head(id: string, client: Queryable = this.db): Promise<BoardHead> {
    if (client === this.db) await this.exists(id)
    const { rows } = await client.query<{ seq: number; hash: string }>('SELECT seq, hash FROM ballots WHERE election_id = $1 ORDER BY seq DESC LIMIT 1', [id])
    return rows[0] ?? { seq: 0, hash: genesisHash(id) }
  }

  // ───────────── înregistrări, numărare, rezultat ─────────────

  async registrations(id: string): Promise<PublicRegistration[]> {
    await this.exists(id)
    const { rows } = await this.db.query<RegistrationRow>(REGISTRATIONS_SQL, [id])
    return rows.map(toRegistration)
  }

  async tally(id: string, client: Queryable = this.db): Promise<TallyInfo> {
    const { rows } = await client.query<{ aggregate: TallyInfo['aggregate'] }>('SELECT aggregate FROM elections WHERE id = $1', [id])
    if (!rows[0]) throw new NotFoundException('Scrutinul nu există')
    const partials = await client.query<PartialRow>(PARTIALS_SQL, [id])
    return { aggregate: rows[0].aggregate, partials: partials.rows.map(toPartial) }
  }

  async result(id: string): Promise<ElectionResult> {
    await this.exists(id)
    const { rows } = await this.db.query<ResultRow>(RESULT_SQL, [id])
    if (!rows[0]) throw new NotFoundException('Rezultatul nu a fost publicat încă')
    return toResult(id, rows[0])
  }

  /**
   * Pachetul de audit în flux (NDJSON), pentru board-uri mari: o linie `{"header": …}` cu scrutinul,
   * înregistrările, numărarea, rezultatul și ultimul hash, apoi câte o linie `{"entry": …}` per buletin,
   * citite din bază în bucăți de câte `batch`. Totul dintr-un singur instantaneu (REPEATABLE READ), iar
   * serverul nu ține niciodată tot board-ul în memorie: `write` așteaptă până se golește conexiunea.
   */
  async streamAuditBundle(id: string, write: (line: string) => Promise<void>, batch = 1000): Promise<void> {
    await this.db.transaction(async (client) => {
      await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
      const election = await this.get(id, client)
      const regs = await client.query<RegistrationRow>(REGISTRATIONS_SQL, [id])
      const tally = await this.tally(id, client)
      const res = await client.query<ResultRow>(RESULT_SQL, [id])
      const head = await this.head(id, client)
      const audit = await client.query<AuditRow>(AUDIT_CHAIN_SQL, [id])
      const timestamp = await this.timestamp(id, client)
      await write(
        JSON.stringify({
          header: {
            election,
            registrations: regs.rows.map(toRegistration),
            tally,
            result: res.rows[0] ? toResult(id, res.rows[0]) : null,
            head,
            auditLog: audit.rows.map(toAuditEntry),
            timestamp,
          },
        }),
      )
      for (let after = 0; ;) {
        const { rows } = await client.query<BallotRow>('SELECT * FROM ballots WHERE election_id = $1 AND seq > $2 ORDER BY seq LIMIT $3', [id, after, batch])
        for (const row of rows) await write(JSON.stringify({ entry: toEntry(row) }))
        if (rows.length < batch) break
        after = rows[rows.length - 1].seq
      }
    })
  }

  /** Marca de timp de la închidere (migrarea 014); null până există. */
  async timestamp(id: string, client: Queryable = this.db): Promise<AuditBundleResponse['timestamp']> {
    return readTimestamp(client, id)
  }

  /** Tot ce are nevoie verificatorul, dintr-un singur instantaneu consistent al bazei. */
  async auditBundle(id: string): Promise<AuditBundleResponse> {
    return this.db.transaction(async (client) => {
      await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
      const election = await this.get(id, client)
      const board = (await client.query<BallotRow>(BOARD_SQL, [id])).rows.map(toEntry)
      const regs = await client.query<RegistrationRow>(REGISTRATIONS_SQL, [id])
      const tally = await this.tally(id, client)
      const res = await client.query<ResultRow>(RESULT_SQL, [id])
      const audit = await client.query<AuditRow>(AUDIT_CHAIN_SQL, [id])
      const last = board.at(-1)
      return {
        auditLog: audit.rows.map(toAuditEntry),
        timestamp: await this.timestamp(id, client),
        election,
        registrations: regs.rows.map(toRegistration),
        board,
        tally,
        result: res.rows[0] ? toResult(id, res.rows[0]) : null,
        head: last ? { seq: last.seq, hash: last.hash } : { seq: 0, hash: genesisHash(id) },
      }
    })
  }
}
