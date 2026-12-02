// Migrări SQL simple: fișierele din migrations/ se aplică în ordine, o singură dată, fiecare
// în tranzacția ei. Un lock consultativ de tranzacție (pg_advisory_xact_lock) evită aplicarea
// dublă când pornesc mai multe servere deodată; se eliberează singur la COMMIT sau ROLLBACK,
// deci merge și printr-un pooler în modul „transaction” (Supabase pe portul 6543), unde un lock
// de sesiune poate rămâne agățat pe o conexiune a pooler-ului.

import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { pgOptions } from './pg-options.js'

export const MIGRATIONS_DIR = fileURLToPath(new URL('../../../migrations/', import.meta.url))

const LOCK_ID = 727001

/** Tabela în care se notează migrările aplicate; aceeași și în sql/schema.sql. */
export const SCHEMA_MIGRATIONS_TABLE = 'CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())'

export interface Migration {
  name: string
  sql: string
}

/** Fișierele din migrations/, în ordinea numelor (001_, 002_, …), cu sfârșituri de rând LF și pe Windows. */
export async function readMigrations(dir = MIGRATIONS_DIR): Promise<Migration[]> {
  const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort()
  return Promise.all(files.map(async (name) => ({ name, sql: (await readFile(join(dir, name), 'utf8')).replace(/\r\n/g, '\n') })))
}

export async function migrate(databaseUrl: string, log: (msg: string) => void = () => undefined): Promise<string[]> {
  const client = new pg.Client(pgOptions(databaseUrl))
  // o conexiune care pică între două interogări emite 'error'; interogarea următoare eșuează oricum
  client.on('error', () => undefined)
  await client.connect()
  const applied: string[] = []
  try {
    for (const migration of await readMigrations()) {
      await client.query('BEGIN')
      try {
        await client.query('SELECT pg_advisory_xact_lock($1)', [LOCK_ID])
        await client.query(SCHEMA_MIGRATIONS_TABLE)
        const done = await client.query('SELECT 1 FROM schema_migrations WHERE name = $1', [migration.name])
        if (done.rowCount) {
          await client.query('COMMIT')
          continue
        }
        await client.query(migration.sql)
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [migration.name])
        await client.query('COMMIT')
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined)
        throw new Error(`Migrarea ${migration.name} a eșuat: ${(err as Error).message}`, { cause: err })
      }
      applied.push(migration.name)
      log(`migrare aplicată: ${migration.name}`)
    }
  } finally {
    await client.end().catch(() => undefined)
  }
  return applied
}
