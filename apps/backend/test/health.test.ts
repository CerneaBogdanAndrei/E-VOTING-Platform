// /health când baza de date nu răspunde (proiect Supabase în pauză, rețea căzută): 503, fără detalii
// în răspunsul public. Fără bază de date: rulează mereu.

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { Logger, ServiceUnavailableException } from '@nestjs/common'
import type { Database } from '../src/db/database.service.js'
import { SystemController } from '../src/system/system.controller.js'

// avertismentul din log e așteptat aici; nu încarcă ieșirea testelor
Logger.overrideLogger(false)

describe('backend: /health', () => {
  it('cu baza indisponibilă răspunde 503, fără adresa sau parola bazei în răspuns', async () => {
    const db = { query: () => Promise.reject(new Error('connect ECONNREFUSED postgres.secret@db.example.com:5432')) } as unknown as Database
    const controller = new SystemController(db)
    await assert.rejects(controller.health(), (err: unknown) => {
      assert.ok(err instanceof ServiceUnavailableException)
      assert.equal(err.getStatus(), 503)
      const body = JSON.stringify(err.getResponse())
      assert.match(body, /Baza de date nu răspunde/)
      assert.ok(!body.includes('secret') && !body.includes('example.com'), body)
      return true
    })
  })

  it('cu baza disponibilă: ok, cu timpul de răspuns', async () => {
    const db = { query: () => Promise.resolve({ rows: [{ '?column?': 1 }] }) } as unknown as Database
    const result = await new SystemController(db).health()
    assert.equal(result.ok, true)
    assert.equal(result.database, true)
    assert.ok(result.latencyMs >= 0)
  })
})
