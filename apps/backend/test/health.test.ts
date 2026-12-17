// /health când baza de date nu răspunde (proiect Supabase în pauză, rețea căzută): 503, fără detalii
// în răspunsul public. Fără bază de date: rulează mereu.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { Logger, ServiceUnavailableException } from '@nestjs/common'
import type { Database } from '../src/db/database.service.js'
import { minAppVersionFrom } from '../src/config.js'
import { SystemController } from '../src/system/system.controller.js'

// avertismentul din log e așteptat aici; nu încarcă ieșirea testelor
Logger.overrideLogger(false)

describe('backend: /health', () => {
  it('cu baza indisponibilă răspunde 503, fără adresa sau parola bazei în răspuns', async () => {
    const db = { query: () => Promise.reject(new Error('connect ECONNREFUSED postgres.secret@db.example.com:5432')) } as unknown as Database
    const controller = new SystemController(db, { minAppVersion: '1.0.0' })
    await assert.rejects(controller.health(), (err: unknown) => {
      assert.ok(err instanceof ServiceUnavailableException)
      assert.equal(err.getStatus(), 503)
      const body = JSON.stringify(err.getResponse())
      assert.match(body, /Baza de date nu răspunde/)
      assert.ok(!body.includes('secret') && !body.includes('example.com'), body)
      // versiunile ajung și în răspunsul 503: aplicația află și atunci dacă trebuie actualizată
      assert.match(body, /"protocolVersion":2/)
      return true
    })
  })

  it('cu baza disponibilă: ok, cu timpul de răspuns', async () => {
    const db = { query: () => Promise.resolve({ rows: [{ '?column?': 1 }] }) } as unknown as Database
    const result = await new SystemController(db, { minAppVersion: '1.2.0' }).health()
    assert.equal(result.ok, true)
    assert.equal(result.database, true)
    assert.ok(result.latencyMs >= 0)
    assert.equal(result.protocolVersion, 2)
    assert.equal(result.minAppVersion, '1.2.0')
    assert.equal(result.serverVersion, JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version)
  })

  it('MIN_APP_VERSION: implicit 1.0.0, altfel o versiune MAJOR.MINOR.PATCH', () => {
    assert.equal(minAppVersionFrom({}), '1.0.0')
    assert.equal(minAppVersionFrom({ MIN_APP_VERSION: '1.3.2' }), '1.3.2')
    assert.throws(() => minAppVersionFrom({ MIN_APP_VERSION: '1.3' }), /MAJOR\.MINOR\.PATCH/)
  })
})
