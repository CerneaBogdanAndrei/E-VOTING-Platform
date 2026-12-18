// Limitarea de rată pe rutele sensibile: ghicirea token-ului comisiei e oprită cu 429,
// iar rutele publice de citire rămân neafectate. Contoarele stricte stau în bază (tabela rate_limits),
// deci sunt comune mai multor instanțe ale serverului și rămân după o repornire.

import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import pg from 'pg'
import { databaseAvailable, resetDatabase, startServer, TEST_DB, type TestServer } from './helpers.js'

const available = await databaseAvailable()

/** O încercare de intrare în panou cu un token ghicit (ruta cu limita strictă). */
const login = (url: string, token: string) =>
  fetch(`${url}/admin/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) })

describe('backend: limitarea de rată', { skip: !available }, () => {
  let s: TestServer
  before(async () => {
    await resetDatabase()
    s = await startServer({ rateLimit: true, sensitiveLimit: 5 })
  })
  after(async () => {
    await s?.close()
  })

  it('ghicirea token-ului comisiei la intrare e oprită după câteva încercări (429)', async () => {
    const statuses: number[] = []
    for (let i = 0; i < 8; i++) {
      const res = await login(s.url, `ghicit-${i}`)
      statuses.push(res.status)
    }
    assert.deepEqual(statuses.slice(0, 5), [401, 401, 401, 401, 401])
    assert.ok(
      statuses.slice(5).every((x) => x === 429),
      statuses.join(','),
    )
  })

  it('rutele publice de citire nu sunt afectate', async () => {
    const res = await fetch(`${s.url}/elections`)
    assert.equal(res.status, 200)
  })

  it('contorul strict e în bază: blocarea rămâne după repornire, iar o a doua instanță o vede', async () => {
    // adresa a fost blocată mai sus pe /admin/login; un server nou, pe aceeași bază, o știe
    const other = await startServer({ rateLimit: true, sensitiveLimit: 5 })
    try {
      const res = await login(other.url, 'altul')
      assert.equal(res.status, 429)
    } finally {
      await other.close()
    }
    const db = new pg.Client({ connectionString: TEST_DB })
    await db.connect()
    try {
      const { rows } = await db.query<{ key: string; throttler: string; hits: number }>('SELECT key, throttler, hits FROM rate_limits')
      // doar ruta sensibilă are contor în bază (limita generală e în memorie); cheia e un hash, nu adresa IP
      assert.equal(rows.length, 1)
      assert.equal(rows[0].throttler, 'strict')
      assert.match(rows[0].key, /^[0-9a-f]{64}$/)
      assert.ok(rows[0].hits >= 9)
    } finally {
      await db.end()
    }
  })

  it('două instanțe împart aceeași limită (încercările se adună)', async () => {
    await resetDatabase()
    const a = await startServer({ rateLimit: true, sensitiveLimit: 5 })
    const b = await startServer({ rateLimit: true, sensitiveLimit: 5 })
    try {
      const statuses: number[] = []
      for (let i = 0; i < 6; i++) {
        const target = i % 2 === 0 ? a : b
        const res = await login(target.url, `ghicit-${i}`)
        statuses.push(res.status)
      }
      assert.deepEqual(statuses, [401, 401, 401, 401, 401, 429])
    } finally {
      await a.close()
      await b.close()
    }
  })

  it('cu RATE_LIMIT=off nu se aplică nicio limită, nici cea strictă (simulatorul, măsurătorile)', async () => {
    await resetDatabase()
    const off = await startServer({ rateLimit: false, sensitiveLimit: 2 })
    try {
      const statuses: number[] = []
      for (let i = 0; i < 6; i++) statuses.push((await login(off.url, `ghicit-${i}`)).status)
      assert.deepEqual(statuses, [401, 401, 401, 401, 401, 401])
    } finally {
      await off.close()
    }
  })

  it('/health răspunde fără token și verifică și baza de date', async () => {
    const res = await fetch(`${s.url}/health`)
    assert.equal(res.status, 200)
    const body = (await res.json()) as { ok: boolean; database: boolean; latencyMs: number }
    assert.equal(body.ok, true)
    assert.equal(body.database, true)
    assert.equal(typeof body.latencyMs, 'number')
  })
})
