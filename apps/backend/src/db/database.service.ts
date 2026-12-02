import { Inject, Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common'
import pg from 'pg'
import { CONFIG, type AppConfig } from '../config.js'
import { pgOptions, poolSize } from './pg-options.js'

export interface Queryable {
  query<T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, values?: unknown[]): Promise<pg.QueryResult<T>>
}

@Injectable()
export class Database implements OnApplicationShutdown {
  private readonly logger = new Logger('Database')
  readonly pool: pg.Pool

  constructor(@Inject(CONFIG) config: AppConfig) {
    this.pool = new pg.Pool({ ...pgOptions(config.databaseUrl), max: poolSize() })
    // O conexiune liberă din bazin poate fi închisă de partea cealaltă (repornirea bazei, pooler-ul
    // Supabase, o întrerupere de rețea). Fără acest ascultător, eroarea ar opri tot procesul Node;
    // așa, bazinul renunță la conexiunea moartă și deschide alta la următoarea cerere.
    this.pool.on('error', (err) => this.logger.warn(`o conexiune liberă la baza de date s-a închis: ${err.message}`))
  }

  query<T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, values?: unknown[]) {
    return this.pool.query<T>(text, values)
  }

  /** Rulează funcția într-o tranzacție; la eroare face ROLLBACK. */
  async transaction<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect()
    // Cât timp e scoasă din bazin, conexiunea nu mai are ascultătorul bazinului: dacă pică acum (în mijlocul
    // unui vot, de exemplu), evenimentul 'error' ar opri procesul. Interogarea în curs eșuează oricum, deci
    // tranzacția se termină cu eroare, iar conexiunea stricată nu se mai întoarce în bazin.
    let broken: Error | undefined
    const onError = (err: Error) => {
      broken = err
      this.logger.warn(`conexiunea la baza de date s-a întrerupt în timpul unei tranzacții: ${err.message}`)
    }
    client.on('error', onError)
    try {
      await client.query('BEGIN')
      const result = await fn(client)
      await client.query('COMMIT')
      return result
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined)
      throw err
    } finally {
      client.removeListener('error', onError)
      client.release(broken)
    }
  }

  async onApplicationShutdown() {
    await this.pool.end()
  }
}

/** Codul PostgreSQL pentru încălcarea unei constrângeri UNIQUE. */
export const isUniqueViolation = (err: unknown, constraint?: string) =>
  (err as { code?: string })?.code === '23505' && (!constraint || (err as { constraint?: string }).constraint === constraint)
