import { readFileSync } from 'node:fs'
import { Controller, Get, Inject, Logger, ServiceUnavailableException } from '@nestjs/common'
import { PROTOCOL_VERSION, type HealthInfo } from '@evoting/api'
import { CONFIG, type AppConfig } from '../config.js'
import { Database } from '../db/database.service.js'

/** Versiunea serverului, din apps/backend/package.json (din dist/src/system/ se urcă trei niveluri). */
export const SERVER_VERSION: string = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')).version

/** Cât așteaptă /health răspunsul bazei înainte să o declare indisponibilă. */
const HEALTH_TIMEOUT_MS = 5000

/** Rutele de sistem: monitorizare. */
@Controller()
export class SystemController {
  private readonly logger = new Logger('Health')

  constructor(
    private readonly db: Database,
    @Inject(CONFIG) private readonly config: Pick<AppConfig, 'minAppVersion'>,
  ) {}

  /** Versiunile, și în răspunsul 503: aplicația află și atunci dacă trebuie actualizată. */
  private versions() {
    return { protocolVersion: PROTOCOL_VERSION, minAppVersion: this.config.minAppVersion, serverVersion: SERVER_VERSION }
  }

  /**
   * Serverul răspunde și baza de date răspunde (un `SELECT 1`). 503 dacă baza nu răspunde în 5 secunde:
   * de exemplu un proiect Supabase gratuit pus în pauză după o săptămână fără activitate. Cauza exactă
   * ajunge doar în logul serverului, nu în răspunsul public (ar putea conține adresa bazei). Răspunsul are și
   * versiunile: protocolul, versiunea minimă a aplicației mobile și versiunea serverului.
   */
  @Get('health')
  async health(): Promise<HealthInfo> {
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
      throw new ServiceUnavailableException({ ok: false, database: false, message: 'Baza de date nu răspunde', ...this.versions() })
    } finally {
      clearTimeout(timer)
    }
    return { ok: true, database: true, latencyMs: Date.now() - started, ...this.versions() }
  }
}
