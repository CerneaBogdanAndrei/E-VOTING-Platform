// Limitarea de rată, în două trepte:
//
//   default  600 de cereri pe minut per IP, pe toate rutele; în memoria fiecărei instanțe (o frână
//            împotriva abuzului, fără un drum în plus până la bază la fiecare cerere);
//   strict   limita rutelor unde un atacator ar încerca ceva prin forță brută (token-ul comisiei,
//            autentificarea, înregistrarea cu CNP-uri ghicite, token-urile trustees); contoarele stau în
//            PostgreSQL (tabela rate_limits), deci sunt comune tuturor instanțelor și supraviețuiesc unei reporniri.
//
// O rută intră în treapta strictă cu decoratorul @Sensitive().

import { Logger, SetMetadata, type ExecutionContext, type OnApplicationShutdown } from '@nestjs/common'
import { ThrottlerStorageService, type ThrottlerOptions, type ThrottlerStorage } from '@nestjs/throttler'
import type { Database } from '../db/database.service.js'

export const STRICT = 'strict'
const SENSITIVE_ROUTE = 'evoting:sensitive-route'

/** Ce întoarce un contor (tipul nu e exportat de @nestjs/throttler). */
type ThrottlerStorageRecord = Awaited<ReturnType<ThrottlerStorage['increment']>>

/** Rută sensibilă: pe lângă limita generală, are și limita strictă, numărată în bază. */
export const Sensitive = () => SetMetadata(SENSITIVE_ROUTE, true)

const isSensitive = (context: ExecutionContext) => Reflect.getMetadata(SENSITIVE_ROUTE, context.getHandler()) === true

/**
 * Cele două trepte, pentru ThrottlerModule. `sensitiveLimit` = cereri pe minut per IP pe rutele sensibile; `enabled`
 * fals (RATE_LIMIT=off, pentru simulator și măsurători) le oprește pe amândouă. Fiecare treaptă are propriul `skipIf`,
 * pentru că în @nestjs/throttler cel al unei trepte îl înlocuiește pe cel global (nu se adaugă la el): cu un `skipIf`
 * doar în ThrottlerModule, treapta strictă rămânea pornită și cu RATE_LIMIT=off.
 */
export function throttlers(sensitiveLimit: number, enabled = true): ThrottlerOptions[] {
  return [
    { name: 'default', ttl: 60_000, limit: 600, skipIf: () => !enabled },
    { name: STRICT, ttl: 60_000, limit: sensitiveLimit, skipIf: (context) => !enabled || !isSensitive(context) },
  ]
}

/** Cât timp rămân în bază contoarele expirate înainte de curățare. */
const SWEEP_INTERVAL_MS = 10 * 60_000

/**
 * Locul contoarelor: treapta strictă în PostgreSQL (o singură instrucțiune atomică pe cerere), restul în
 * memorie. Dacă baza nu răspunde, contorul strict se ține temporar în memorie: ruta oricum va eșua fără bază,
 * iar limitarea nu trebuie să fie cea care oprește serverul.
 */
export class RateLimitStorage implements ThrottlerStorage, OnApplicationShutdown {
  private readonly logger = new Logger('RateLimit')
  private readonly memory = new ThrottlerStorageService()
  private db: Database | null = null
  private sweep: NodeJS.Timeout | null = null

  /** Legătura cu baza vine după crearea modulului (ThrottlerModule nu poate injecta servicii din AppModule). */
  attach(db: Database) {
    this.db = db
    this.sweep ??= setInterval(() => void this.removeExpired(), SWEEP_INTERVAL_MS)
    this.sweep.unref()
  }

  async increment(key: string, ttl: number, limit: number, blockDuration: number, throttlerName: string): Promise<ThrottlerStorageRecord> {
    if (throttlerName !== STRICT || !this.db) return this.memory.increment(key, ttl, limit, blockDuration, throttlerName)
    try {
      return await this.incrementInDatabase(this.db, key, ttl, limit, blockDuration, throttlerName)
    } catch (err) {
      this.logger.warn(`contorul din bază nu a putut fi actualizat (${(err as Error).message}); se numără temporar în memorie`)
      return this.memory.increment(key, ttl, limit, blockDuration, throttlerName)
    }
  }

  private async incrementInDatabase(
    db: Database,
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    name: string,
  ): Promise<ThrottlerStorageRecord> {
    // fereastra expirată începe de la 1; peste limită, blocarea pornește o singură dată și nu se prelungește
    const { rows } = await db.query<{ hits: number; window_ms: number; blocked_ms: number | null }>(
      `INSERT INTO rate_limits AS r (key, throttler, hits, window_end, blocked_until)
       VALUES ($1, $2, 1, now() + make_interval(secs => $3::float8 / 1000),
               CASE WHEN 1 > $4 THEN now() + make_interval(secs => $5::float8 / 1000) END)
       ON CONFLICT (key, throttler) DO UPDATE SET
         hits = CASE WHEN r.window_end <= now() THEN 1 ELSE r.hits + 1 END,
         window_end = CASE WHEN r.window_end <= now() THEN EXCLUDED.window_end ELSE r.window_end END,
         blocked_until = CASE
           WHEN r.blocked_until > now() THEN r.blocked_until
           WHEN (CASE WHEN r.window_end <= now() THEN 1 ELSE r.hits + 1 END) > $4 THEN now() + make_interval(secs => $5::float8 / 1000)
         END
       RETURNING hits,
         GREATEST(0, EXTRACT(EPOCH FROM (window_end - now())) * 1000)::float8 AS window_ms,
         (EXTRACT(EPOCH FROM (blocked_until - now())) * 1000)::float8 AS blocked_ms`,
      [key, name, ttl, limit, blockDuration],
    )
    const row = rows[0]
    const blocked = row.blocked_ms !== null && row.blocked_ms > 0
    return {
      totalHits: row.hits,
      timeToExpire: Math.ceil(row.window_ms / 1000),
      isBlocked: blocked,
      timeToBlockExpire: blocked ? Math.ceil(row.blocked_ms! / 1000) : 0,
    }
  }

  /** Șterge contoarele cu fereastra și blocarea trecute (oricare instanță o poate face, fără conflicte). */
  async removeExpired() {
    try {
      await this.db?.query(`DELETE FROM rate_limits WHERE window_end < now() AND (blocked_until IS NULL OR blocked_until < now())`)
    } catch (err) {
      this.logger.warn(`curățarea contoarelor a eșuat: ${(err as Error).message}`)
    }
  }

  onApplicationShutdown() {
    if (this.sweep) clearInterval(this.sweep)
    this.sweep = null
    this.memory.onApplicationShutdown()
  }
}
