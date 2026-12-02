// Opțiunile de conexiune PostgreSQL: când se cere SSL și când se verifică certificatul.
// Test fără bază de date: rulează mereu, și fără TEST_DATABASE_URL.

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { pgOptions, poolSize, sslWarning } from '../src/db/pg-options.js'

const REMOTE = 'postgresql://u:p@db.example.com:5432/postgres'
const LOCAL = 'postgres://evoting:evoting@localhost:5432/evoting'

describe('backend: opțiunile de conexiune la baza de date', () => {
  it('local fără SSL, la distanță cu SSL (fără verificarea certificatului, cu avertisment)', () => {
    assert.equal(pgOptions(LOCAL, {}).ssl, false)
    assert.deepEqual(pgOptions(REMOTE, {}).ssl, { rejectUnauthorized: false })
    assert.match(sslWarning(REMOTE, {}) ?? '', /certificatul serverului nu e verificat/)
    assert.equal(sslWarning(LOCAL, {}), null)
  })

  it('sslmode=disable din URL oprește SSL și la un server la distanță; sslmode dispare din URL', () => {
    const opts = pgOptions(`${REMOTE}?sslmode=disable`, {})
    assert.equal(opts.ssl, false)
    assert.equal(opts.connectionString?.includes('sslmode'), false)
    assert.deepEqual(pgOptions(`${LOCAL}?sslmode=require`, {}).ssl, { rejectUnauthorized: false })
  })

  it('DATABASE_PASSWORD înlocuiește parola din URL, fără codificare manuală a caracterelor speciale', () => {
    const password = 'p@r#ol/a?%20!'
    const opts = pgOptions('postgresql://postgres.abc:[YOUR-DATABASE-PASSWORD]@aws-0-eu-central-1.pooler.supabase.com:5432/postgres', {
      DATABASE_PASSWORD: password,
    })
    // pg citește adresa la fel: URL, apoi decodeURIComponent pe utilizator și parolă (conectarea reală: database.e2e.test.ts)
    const url = new URL(opts.connectionString!)
    assert.equal(decodeURIComponent(url.password), password)
    assert.equal(decodeURIComponent(url.username), 'postgres.abc')
    assert.equal(url.hostname, 'aws-0-eu-central-1.pooler.supabase.com')
    assert.equal(opts.application_name, 'evoting-backend')
  })

  it('greșelile frecvente la copierea adresei din Supabase au mesaje clare, fără parola în ele', () => {
    assert.throws(() => pgOptions('postgresql://postgres.abc:[YOUR-PASSWORD]@h.pooler.supabase.com:5432/postgres', {}), /\[YOUR-PASSWORD\].*DATABASE_PASSWORD/)
    // forma nouă din panoul Supabase
    assert.throws(
      () => pgOptions('postgresql://postgres.abc:[YOUR-DATABASE-PASSWORD]@h.pooler.supabase.com:5432/postgres', {}),
      /\[YOUR-DATABASE-PASSWORD\].*DATABASE_PASSWORD/,
    )
    assert.throws(
      () => pgOptions('postgresql://u:secret#1@h.example.com:5432/postgres', {}),
      (err: Error) => /DATABASE_PASSWORD/.test(err.message) && !err.message.includes('secret'),
    )
  })

  it('DATABASE_POOL_MAX: implicit 20, altfel un întreg între 1 și 100', () => {
    assert.equal(poolSize({}), 20)
    assert.equal(poolSize({ DATABASE_POOL_MAX: '10' }), 10)
    assert.throws(() => poolSize({ DATABASE_POOL_MAX: '0' }), /între 1 și 100/)
    assert.throws(() => poolSize({ DATABASE_POOL_MAX: 'mult' }), /între 1 și 100/)
  })

  it('DATABASE_SSL are întâietate, iar DATABASE_CA pornește verificarea certificatului', () => {
    assert.equal(pgOptions(`${REMOTE}?sslmode=require`, { DATABASE_SSL: 'off' }).ssl, false)
    assert.deepEqual(pgOptions(`${LOCAL}?sslmode=disable`, { DATABASE_SSL: 'on' }).ssl, { rejectUnauthorized: false })
    const ca = '-----BEGIN CERTIFICATE-----\\nAAAA\\n-----END CERTIFICATE-----'
    assert.deepEqual(pgOptions(REMOTE, { DATABASE_CA: ca }).ssl, { ca: ca.replace(/\\n/g, '\n'), rejectUnauthorized: true })
    assert.equal(sslWarning(REMOTE, { DATABASE_CA: ca }), null)
  })
})
