// Integritatea de la închidere, pe PostgreSQL real: marca de timp RFC 3161 pe registru (cu o autoritate de timp de
// test, pornită aici), reîncercată când autoritatea nu răspunde, și jurnalul de audit append-only, cu lanț de hash-uri
// calculat de baza de date.

import assert from 'node:assert/strict'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { after, before, describe, it } from 'node:test'
import { generateCnp, prepareBallot, submitAllTrusteeKeys, submitBallot, type ApiClient } from '@evoting/api'
import { createTimestampVerifier } from '@evoting/api/timestamp'
import { createTestTsa, type TestTsa } from '@evoting/api/timestamp/test-tsa'
import { checkAuditChain, generateCredential, verifyElection } from '@evoting/crypto'
import { databaseAvailable, electionInput, resetDatabase, sql, startServer, type TestServer } from './helpers.js'

const available = await databaseAvailable()

/** Autoritatea de test pe un port local; `down` o face să răspundă cu 503 (indisponibilă). */
async function startTsa(): Promise<{ tsa: TestTsa; url: string; server: Server; setDown(down: boolean): void }> {
  const tsa = await createTestTsa()
  let down = false
  const server = createServer((req, res) => {
    const chunks: Buffer[] = []
    req.on('data', (c: Buffer) => chunks.push(c))
    req.on('end', () => {
      if (down) {
        res.writeHead(503).end()
        return
      }
      tsa
        .respond(new Uint8Array(Buffer.concat(chunks)))
        .then((body) => res.writeHead(200, { 'Content-Type': 'application/timestamp-reply' }).end(Buffer.from(body)))
        .catch(() => res.writeHead(400).end())
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return { tsa, server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/tsr`, setDown: (d) => (down = d) }
}

async function votedElection(api: ApiClient, voters: number) {
  const { election, trusteeTokens } = await api.createElection(electionInput())
  const { keys } = await submitAllTrusteeKeys(api, election.id, trusteeTokens)
  const cnps = Array.from({ length: voters }, () => generateCnp(Math.random))
  await api.importEligible(election.id, cnps.join('\n'))
  const opened = await api.openElection(election.id)
  for (const [i, cnp] of cnps.entries()) {
    const v = generateCredential()
    await api.registerOcr(election.id, { cnp, credentialPubkey: v.publicKey })
    const ballot = prepareBallot(opened, v, i % 3)
    await submitBallot(api, opened, v, ballot)
  }
  return { election, keys, trusteeTokens }
}

describe('backend: marca de timp pe registru și jurnalul cu lanț', { skip: !available }, () => {
  let s: TestServer
  let tsa: Awaited<ReturnType<typeof startTsa>>
  before(async () => {
    await resetDatabase()
    tsa = await startTsa()
    s = await startServer({ tsaUrl: tsa.url, autoCloseIntervalMs: 200 })
  })
  after(async () => {
    await s?.close()
    tsa?.server.close()
  })

  it('la închidere, registrul primește marca autorității; verificatorul o verifică până la rădăcina ei', async () => {
    const { election } = await votedElection(s.api, 3)
    await s.api.closeElection(election.id)
    const bundle = await s.anonymous.getAuditBundle(election.id)
    assert.ok(bundle.timestamp, 'marca de timp lipsește')
    assert.equal(bundle.timestamp.boardSeq, 3)
    assert.equal(bundle.timestamp.boardHead, bundle.board.at(-1)!.hash)
    assert.equal(bundle.timestamp.tsaUrl, tsa.url)
    const report = await verifyElection(bundle, { timestamp: createTimestampVerifier([tsa.tsa.rootPem]), requireTimestamp: true })
    const step = report.steps.find((x) => x.id === 'timestamp')!
    assert.equal(step.status, 'ok', JSON.stringify(step))
    // fără rădăcina autorității de test (doar FreeTSA), marca nu e de încredere
    const untrusted = await verifyElection(bundle, { timestamp: createTimestampVerifier() })
    assert.equal(untrusted.steps.find((x) => x.id === 'timestamp')!.status, 'fail')
    // jurnalul notează marca, iar lanțul lui trece
    assert.ok(bundle.auditLog.some((e) => e.action === 'board.timestamp'))
    assert.deepEqual(checkAuditChain(election.id, bundle.auditLog), [])
  })

  it('autoritatea indisponibilă la închidere: închiderea merge, iar marca se obține la reîncercare', async () => {
    const { election } = await votedElection(s.api, 2)
    tsa.setDown(true)
    const closed = await s.api.closeElection(election.id)
    assert.equal(closed.status, 'closed')
    assert.equal((await s.anonymous.getAuditBundle(election.id)).timestamp, null)
    const pending = await sql<{ attempts: number; last_error: string }>('SELECT attempts, last_error FROM board_timestamps WHERE election_id = $1', [
      election.id,
    ])
    assert.ok(pending.rows[0].attempts >= 1)
    assert.match(pending.rows[0].last_error, /503/)
    tsa.setDown(false)
    let stamped = null
    for (let k = 0; k < 50 && !stamped; k++) {
      await new Promise((r) => setTimeout(r, 100))
      stamped = (await s.anonymous.getAuditBundle(election.id)).timestamp
    }
    assert.ok(stamped, 'marca nu a fost obținută la reîncercare')
    const report = await verifyElection(await s.anonymous.getAuditBundle(election.id), { timestamp: createTimestampVerifier([tsa.tsa.rootPem]) })
    assert.equal(report.steps.find((x) => x.id === 'timestamp')!.status, 'ok')
  })

  it('marca primită și jurnalul nu se mai pot schimba sau șterge, nici direct în baza de date', async () => {
    const { election } = await votedElection(s.api, 1)
    await s.api.closeElection(election.id)
    await assert.rejects(sql("UPDATE board_timestamps SET gen_time = now() - interval '1 day' WHERE election_id = $1", [election.id]), /definitivă/)
    await assert.rejects(sql('DELETE FROM board_timestamps WHERE election_id = $1', [election.id]), /definitivă/)
    await assert.rejects(sql("UPDATE audit_log SET actor = 'altcineva' WHERE election_id = $1", [election.id]), /append-only/)
    await assert.rejects(sql('DELETE FROM audit_log WHERE election_id = $1', [election.id]), /append-only/)
    await assert.rejects(sql('TRUNCATE audit_log'), /append-only/)
    // o intrare inserată direct primește și ea numărul și hash-ul ei (trigger-ul nu poate fi ocolit), iar lanțul rămâne valid
    await sql("INSERT INTO audit_log (election_id, actor, action, payload) VALUES ($1, 'dba', 'manual', '{\"nota\": \"test\"}')", [election.id])
    const log = (await s.anonymous.getAuditBundle(election.id)).auditLog
    assert.equal(log.at(-1)!.action, 'manual')
    assert.equal(log.at(-1)!.payload, '{"nota": "test"}')
    assert.deepEqual(checkAuditChain(election.id, log), [])
  })

  it('cu TSA_URL=off nu se cere nicio marcă; verificatorul arată pasul ca sărit', async () => {
    const off = await startServer({ tsaUrl: null })
    try {
      const { election } = await votedElection(off.api, 1)
      await off.api.closeElection(election.id)
      const bundle = await off.anonymous.getAuditBundle(election.id)
      assert.equal(bundle.timestamp, null)
      const report = await verifyElection(bundle)
      assert.equal(report.ok, true)
      assert.equal(report.steps.find((x) => x.id === 'timestamp')!.status, 'skipped')
    } finally {
      await off.close()
    }
  })
})
