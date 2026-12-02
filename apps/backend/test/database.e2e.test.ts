// Baza de date în situațiile dintr-o instalare reală (Supabase): conexiuni închise de server (pooler-ul,
// o repornire, rețeaua), mai multe servere care pornesc deodată, schema creată din scriptul
// sql/schema.sql în loc de migrări și parola cu caractere speciale dată separat.

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { setTimeout as sleep } from 'node:timers/promises'
import { describe, it } from 'node:test'
import pg from 'pg'
import { ApiError, generateCnp, prepareBallot, submitBallot } from '@evoting/api'
import { generateCredential, generateTrusteeKey, verifyElection } from '@evoting/crypto'
import type { AppConfig } from '../src/config.js'
import { Database } from '../src/db/database.service.js'
import { migrate, readMigrations } from '../src/db/migrate.js'
import { APPLICATION_NAME, pgOptions } from '../src/db/pg-options.js'
import { SCHEMA_SQL_FILE } from '../src/db/schema-sql.js'
import { databaseAvailable, electionInput, resetDatabase, sql, startServer, TEST_DB } from './helpers.js'

const available = await databaseAvailable()

/** Structura schemei public: coloane, constrângeri, indecși, trigger-e, funcții, RLS și migrările notate. */
async function schemaSnapshot() {
  const rows = async (text: string) => (await sql(text)).rows
  return {
    columns: await rows(
      `SELECT table_name, column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = 'public' ORDER BY 1, 2`,
    ),
    constraints: await rows(
      `SELECT conrelid::regclass::text AS tbl, conname, pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE connamespace = 'public'::regnamespace ORDER BY 1, 2`,
    ),
    indexes: await rows(`SELECT indexname, indexdef FROM pg_indexes WHERE schemaname = 'public' ORDER BY 1`),
    triggers: await rows(
      `SELECT t.tgname, pg_get_triggerdef(t.oid) AS def FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
       WHERE NOT t.tgisinternal AND c.relnamespace = 'public'::regnamespace ORDER BY 1`,
    ),
    functions: await rows(`SELECT proname, proconfig FROM pg_proc WHERE pronamespace = 'public'::regnamespace ORDER BY 1`),
    rls: await rows(`SELECT relname, relrowsecurity FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' ORDER BY 1`),
    migrations: await rows('SELECT name FROM schema_migrations ORDER BY name'),
  }
}

/** Așteaptă până când interogarea dată rulează pe server; întoarce pid-ul conexiunii. */
async function runningPid(queryStart: string): Promise<number> {
  for (let i = 0; i < 100; i++) {
    const { rows } = await sql<{ pid: number }>('SELECT pid FROM pg_stat_activity WHERE application_name = $1 AND query LIKE $2', [
      APPLICATION_NAME,
      `${queryStart}%`,
    ])
    if (rows[0]) return rows[0].pid
    await sleep(50)
  }
  throw new Error(`interogarea „${queryStart}” nu a pornit`)
}

describe('backend: baza de date ca în producție (Supabase)', { skip: !available }, () => {
  it('scriptul sql/schema.sql creează exact schema migrărilor; serverul pornit după el nu mai aplică nimic', async () => {
    await resetDatabase()
    const migrations = await readMigrations()
    assert.equal((await migrate(TEST_DB)).length, migrations.length)
    const viaMigrations = await schemaSnapshot()
    assert.equal(viaMigrations.migrations.length, migrations.length)

    await resetDatabase()
    const script = await readFile(SCHEMA_SQL_FILE, 'utf8')
    await sql(script)
    assert.deepEqual(await schemaSnapshot(), viaMigrations)
    assert.deepEqual(await migrate(TEST_DB), [])

    // rulat a doua oară (tabelele există), scriptul se oprește în tranzacție, fără să schimbe ceva
    await assert.rejects(sql(script), /already exists|există deja/)
    assert.deepEqual(await schemaSnapshot(), viaMigrations)
  })

  it('trei servere care pornesc deodată: fiecare migrare se aplică o singură dată, fără erori', async () => {
    await resetDatabase()
    const runs = await Promise.all([migrate(TEST_DB), migrate(TEST_DB), migrate(TEST_DB)])
    assert.deepEqual(
      runs.flat().sort(),
      (await readMigrations()).map((m) => m.name),
    )
  })

  it('conexiunile libere închise de server nu opresc procesul; cererile următoare merg', async () => {
    await resetDatabase()
    const s = await startServer()
    try {
      await Promise.all([s.api.listElections(), s.api.listElections(), s.api.listElections()])
      const killed = await sql('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE application_name = $1 AND pid <> pg_backend_pid()', [
        APPLICATION_NAME,
      ])
      assert.ok((killed.rowCount ?? 0) >= 1)
      await sleep(200)
      assert.ok(Array.isArray(await s.api.listElections()))
      const health = await fetch(`${s.url}/health`)
      assert.equal(health.status, 200)
    } finally {
      await s.close()
    }
  })

  it('o tranzacție întreruptă de server (în mijlocul unui vot, de exemplu) eșuează curat, fără să oprească procesul', async () => {
    const db = new Database({ databaseUrl: TEST_DB } as AppConfig)
    try {
      const running = db.transaction((client) => client.query('SELECT pg_sleep(30)'))
      // Le așteptăm pe amândouă deodată: eroarea tranzacției poate sosi înaintea răspunsului la
      // pg_terminate_backend (pe Linux se întâmplă), iar o promisiune respinsă pe care încă n-o
      // așteaptă nimeni e raportată de Node ca eroare netratată și pică testul.
      await Promise.all([
        assert.rejects(running, /terminating connection|Connection terminated/),
        runningPid('SELECT pg_sleep').then((pid) => sql('SELECT pg_terminate_backend($1)', [pid])),
      ])
      // bazinul a renunțat la conexiunea moartă și deschide alta
      assert.equal((await db.query<{ x: number }>('SELECT 1 AS x')).rows[0].x, 1)
      assert.equal((await db.transaction((client) => client.query<{ x: number }>('SELECT 2 AS x'))).rows[0].x, 2)
    } finally {
      await db.onApplicationShutdown()
    }
  })

  it('înregistrări simultane: persoane diferite în paralel; aceeași persoană de pe două telefoane rămâne cu un singur credential', async () => {
    await resetDatabase()
    const s = await startServer()
    try {
      const { election, trusteeTokens } = await s.api.createElection(electionInput({ trustees: [{ name: 'T1' }] }))
      await s.api.submitTrusteeKey(election.id, trusteeTokens[0].token, generateTrusteeKey(election.id, trusteeTokens[0].trusteeId).publicKey)
      const cnps = new Set<string>()
      while (cnps.size < 12) cnps.add(generateCnp(Math.random))
      const people = [...cnps]
      await s.api.importEligible(election.id, people.join('\n'))
      const opened = await s.api.openElection(election.id)

      // toți deodată (înregistrarea blochează scrutinul doar partajat)
      const phones = people.map(() => generateCredential())
      const regs = await Promise.all(people.map((cnp, i) => s.api.registerOcr(election.id, { cnp, credentialPubkey: phones[i].publicKey })))
      assert.equal(regs.length, people.length)

      // prima persoană își schimbă telefonul de pe două telefoane noi, în același timp
      const [a, b] = [generateCredential(), generateCredential()]
      const both = await Promise.allSettled([a, b].map((p) => s.api.registerOcr(election.id, { cnp: people[0], credentialPubkey: p.publicKey })))
      for (const r of both) if (r.status === 'rejected') assert.equal((r.reason as ApiError).status, 409, String(r.reason))
      const published = (await s.anonymous.getRegistrations(election.id)).map((r) => r.credentialPubkey)
      assert.equal(published.length, people.length)
      const kept = [a, b].filter((p) => published.includes(p.publicKey))
      assert.equal(kept.length, 1)
      assert.ok(!published.includes(phones[0].publicKey))

      // voturi simultane după toate astea: lanțul rămâne corect
      const voters = [kept[0], ...phones.slice(1, 6)]
      await Promise.all(voters.map((v, i) => submitBallot(s.api, opened, v, prepareBallot(opened, v, i % 3))))
      const bundle = await s.anonymous.getAuditBundle(election.id)
      assert.equal(bundle.board.length, voters.length)
      const report = await verifyElection({ election: bundle.election, registrations: bundle.registrations, board: bundle.board })
      assert.equal(report.ok, true, JSON.stringify(report.steps.filter((x) => x.status === 'fail')))
    } finally {
      await s.close()
    }
  })

  it('DATABASE_PASSWORD cu caractere speciale (@ # / ? % :) chiar conectează, fără codificare în URL', async () => {
    const role = 'evoting_parola_speciala'
    const password = "p@r#ol/a?%20!:x'y"
    await sql(`DROP ROLE IF EXISTS ${role}`)
    await sql(`CREATE ROLE ${role} LOGIN PASSWORD '${password.replace(/'/g, "''")}'`)
    try {
      const url = new URL(TEST_DB)
      url.username = role
      url.password = 'parola-gresita'
      const client = new pg.Client(pgOptions(url.toString(), { DATABASE_PASSWORD: password }))
      await client.connect()
      try {
        assert.equal((await client.query<{ u: string }>('SELECT current_user AS u')).rows[0].u, role)
      } finally {
        await client.end()
      }
    } finally {
      await sql(`DROP ROLE IF EXISTS ${role}`)
    }
  })
})
