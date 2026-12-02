// Fișierul sql/schema.sql (de lipit în SQL Editor-ul Supabase) e generat din migrations/: testul
// verifică să fie la zi, ca o migrare nouă să nu rămână doar pe jumătate publicată.
// Fără bază de date: rulează mereu. Că scriptul creează exact aceeași schemă ca serverul se
// verifică pe PostgreSQL, în database.e2e.test.ts.

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { describe, it } from 'node:test'
import { readMigrations } from '../src/db/migrate.js'
import { buildSchemaSql, SCHEMA_SQL_FILE } from '../src/db/schema-sql.js'

describe('backend: scriptul SQL al schemei (sql/schema.sql)', () => {
  it('e la zi cu migrations/ (altfel: npm run sql -w @evoting/backend)', async () => {
    const expected = buildSchemaSql(await readMigrations())
    const actual = (await readFile(SCHEMA_SQL_FILE, 'utf8')).replace(/\r\n/g, '\n')
    assert.ok(actual === expected, 'sql/schema.sql nu corespunde migrărilor: rulează npm run sql -w @evoting/backend')
  })

  it('conține toate migrările, în ordine, fiecare notată în schema_migrations, totul într-o tranzacție', async () => {
    const migrations = await readMigrations()
    assert.ok(migrations.length >= 5)
    const sql = buildSchemaSql(migrations)
    assert.ok(sql.trimStart().startsWith('--'))
    assert.match(sql, /^BEGIN;$/m)
    assert.match(sql.trimEnd(), /COMMIT;$/)
    let at = sql.indexOf('CREATE TABLE IF NOT EXISTS schema_migrations')
    assert.ok(at > 0)
    for (const m of migrations) {
      const next = sql.indexOf(`INSERT INTO schema_migrations (name) VALUES ('${m.name}');`)
      assert.ok(next > at, `${m.name} lipsește sau nu e în ordine`)
      at = next
    }
  })
})
