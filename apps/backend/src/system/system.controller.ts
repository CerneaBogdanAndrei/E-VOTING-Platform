import { Controller, Get, Logger, ServiceUnavailableException } from '@nestjs/common'
import { Database } from '../db/database.service.js'

/** Cât așteaptă /health răspunsul bazei înainte să o declare indisponibilă. */
const HEALTH_TIMEOUT_MS = 5000

/** Rutele de sistem: monitorizare. */
@Controller()
export class SystemController {
  private readonly logger = new Logger('Health')

  constructor(private readonly db: Database) {}

  /**
   * Serverul răspunde și baza de date răspunde (un `SELECT 1`). 503 dacă baza nu răspunde în 5 secunde:
   * de exemplu un proiect Supabase gratuit pus în pauză după o săptămână fără activitate. Cauza exactă
   * ajunge doar în logul serverului, nu în răspunsul public (ar putea conține adresa bazei).
   */
  @Get('health')
  async health() {
    const started = Date.now()
    let timer: NodeJS.Timeout | undefined
    try {
      await Promise.race([
        this.db.query('SELECT 1'),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error(`niciun răspuns în ${HEALTH_TIMEOUT_MS / 1000} s`)), HEALTH_TIMEOUT_MS)
        }),
      ])
    } catch (err) {
      this.logger.warn(`baza de date nu răspunde: ${(err as Error).message}`)
      throw new ServiceUnavailableException({ ok: false, database: false, message: 'Baza de date nu răspunde' })
    } finally {
      clearTimeout(timer)
    }
    return { ok: true, database: true, latencyMs: Date.now() - started }
  }
}
