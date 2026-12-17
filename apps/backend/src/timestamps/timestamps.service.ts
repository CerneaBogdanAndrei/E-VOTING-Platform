// Marca de timp RFC 3161 pe registru, la închiderea votului (protocolul 2). În tranzacția închiderii se scrie
// amprenta registrului de atunci (board_timestamps, migrarea 014); după COMMIT, serverul o trimite autorității de
// marcare a timpului (TSA_URL, implicit FreeTSA) și păstrează răspunsul semnat. Dacă autoritatea nu răspunde,
// închiderea nu pică: marca se cere din nou la fiecare minut (AutoCloseService), până reușește.

import { Inject, Injectable, Logger } from '@nestjs/common'
import type { AuditBundleResponse, BoardHead } from '@evoting/api'
import { requestTimestamp } from '@evoting/api/timestamp'
import { boardTimestampImprint } from '@evoting/crypto'
import { AuditService } from '../audit/audit.service.js'
import { CONFIG, type AppConfig } from '../config.js'
import { Database, type Queryable } from '../db/database.service.js'

/** Cât așteaptă răspunsul autorității (închiderea așteaptă marca, dar nu mai mult de atât). */
const TSA_TIMEOUT_MS = 10_000

interface TimestampRow {
  election_id: string
  board_seq: number
  board_head: string
  imprint: string
  tsa_url: string
  token: string | null
  gen_time: Date | null
}

@Injectable()
export class TimestampsService {
  private readonly logger = new Logger('Timestamp')

  constructor(
    private readonly db: Database,
    private readonly audit: AuditService,
    @Inject(CONFIG) private readonly config: AppConfig,
  ) {}

  /** În tranzacția închiderii: amprenta registrului de atunci, de marcat după COMMIT. */
  async prepare(client: Queryable, electionId: string, head: BoardHead, protocolVersion: number) {
    if (!this.config.tsaUrl || protocolVersion < 2) return
    await client.query(
      `INSERT INTO board_timestamps (election_id, board_seq, board_head, imprint, tsa_url) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (election_id) DO NOTHING`,
      [electionId, head.seq, head.hash, boardTimestampImprint(electionId, head.seq, head.hash), this.config.tsaUrl],
    )
  }

  /** Cere marca pentru un scrutin închis. Nu aruncă: o eroare se notează, iar cererea se reia mai târziu. */
  async stamp(electionId: string): Promise<boolean> {
    const { rows } = await this.db.query<TimestampRow>('SELECT * FROM board_timestamps WHERE election_id = $1 AND token IS NULL', [electionId])
    const row = rows[0]
    if (!row) return false
    try {
      const { token, genTime } = await requestTimestamp(row.tsa_url, row.imprint, { timeoutMs: TSA_TIMEOUT_MS })
      await this.db.transaction(async (client) => {
        const updated = await client.query(
          'UPDATE board_timestamps SET token = $2, gen_time = $3, stamped_at = now(), last_error = NULL WHERE election_id = $1 AND token IS NULL',
          [electionId, token, genTime],
        )
        // altă instanță a pus marca între timp: a ei rămâne
        if (!updated.rowCount) return
        await this.audit.log('server', 'board.timestamp', electionId, { boardSeq: row.board_seq, tsaUrl: row.tsa_url, genTime }, client)
      })
      this.logger.log(`registrul scrutinului ${electionId} a primit marca de timp (${genTime})`)
      return true
    } catch (err) {
      const message = (err as Error).message
      await this.db
        .query('UPDATE board_timestamps SET attempts = attempts + 1, last_error = $2 WHERE election_id = $1 AND token IS NULL', [
          electionId,
          message.slice(0, 500),
        ])
        .catch(() => undefined)
      this.logger.warn(`marca de timp pentru ${electionId} nu s-a putut obține (se reîncearcă): ${message}`)
      return false
    }
  }

  /** Mărcile încă neprimite (autoritatea n-a răspuns la închidere): încă o încercare. */
  async retryPending(): Promise<void> {
    const { rows } = await this.db.query<{ election_id: string }>('SELECT election_id FROM board_timestamps WHERE token IS NULL ORDER BY requested_at LIMIT 20')
    for (const r of rows) await this.stamp(r.election_id)
  }

  /** Marca primită, pentru pachetul de audit. */
  async get(electionId: string, client: Queryable = this.db): Promise<AuditBundleResponse['timestamp']> {
    return readTimestamp(client, electionId)
  }
}

/** Marca de timp a unui scrutin, în forma din pachetul de audit; null până există. */
export async function readTimestamp(client: Queryable, electionId: string): Promise<AuditBundleResponse['timestamp']> {
  const { rows } = await client.query<TimestampRow>('SELECT * FROM board_timestamps WHERE election_id = $1 AND token IS NOT NULL', [electionId])
  const r = rows[0]
  if (!r) return null
  return { boardSeq: r.board_seq, boardHead: r.board_head, tsaUrl: r.tsa_url, token: r.token!, genTime: r.gen_time!.toISOString() }
}
