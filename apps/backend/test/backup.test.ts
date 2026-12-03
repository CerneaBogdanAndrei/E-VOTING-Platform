// Copia de siguranță (npm run backup): comanda pg_dump construită corect, fără parolă în linia de comandă.
// Fără bază de date și fără Docker: se verifică doar planul comenzii.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { BACKUPS_DIR, dumpPlan } from '../src/db/backup.js'
import { SUPABASE_CA_FILE } from '../src/db/pg-options.js'

const NOW = new Date('2026-12-02T21:30:05.123Z')

describe('backend: copia de siguranță a bazei (pg_dump prin Docker)', () => {
  it('Supabase: imaginea după versiunea serverului, certificatul verificat, parola doar în mediu', () => {
    const password = 'p@r#ol/a?%20'
    const plan = dumpPlan('postgresql://postgres.abc:[YOUR-PASSWORD]@aws-1-eu-west-1.pooler.supabase.com:5432/postgres', 17, NOW, {
      DATABASE_PASSWORD: password,
    })
    assert.equal(plan.image, 'postgres:17-alpine')
    assert.equal(plan.env.PGPASSWORD, password)
    assert.equal(plan.env.PGSSLMODE, 'verify-full')
    assert.equal(plan.env.DB_CA, readFileSync(SUPABASE_CA_FILE, 'utf8'))
    assert.ok(!plan.args.join(' ').includes(password) && !plan.args.join(' ').includes('p%40r'), 'parola nu apare în argumente')
    const at = (flag: string) => plan.args[plan.args.indexOf(flag) + 1]
    assert.equal(at('--host'), 'aws-1-eu-west-1.pooler.supabase.com')
    assert.equal(at('--username'), 'postgres.abc')
    assert.equal(at('--dbname'), 'postgres')
    assert.ok(plan.args.includes('--schema=public') && plan.args.includes('--no-owner'))
    assert.equal(plan.file, `${BACKUPS_DIR}supabase-2026-12-02T21-30-05.sql`)
  })

  it('baza locală: din container se ajunge prin host.docker.internal, fără SSL', () => {
    const plan = dumpPlan('postgres://evoting:evoting@localhost:5433/evoting_dev', 16, NOW, {})
    const at = (flag: string) => plan.args[plan.args.indexOf(flag) + 1]
    assert.equal(at('--host'), 'host.docker.internal')
    assert.equal(at('--port'), '5433')
    assert.equal(plan.env.PGSSLMODE, 'disable')
    assert.equal(plan.image, 'postgres:16-alpine')
  })
})
