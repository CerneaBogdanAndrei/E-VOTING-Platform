// Datele personale, pe PostgreSQL real: pseudonimul CNP diferit la fiecare scrutin (protocolul 2; scrutinele vechi
// își păstrează amprenta) și ștergerea datelor de identitate după perioada de contestații (GDPR), cu registrul
// verificabil și după ștergere.

import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import { generateCnp, prepareBallot, submitAllTrusteeKeys, submitBallot, type ApiClient } from '@evoting/api'
import { checkAuditChain, cnpHmac, cnpPseudonym, generateCredential, partialDecrypt, verifyElection } from '@evoting/crypto'
import { databaseAvailable, electionInput, rejects, resetDatabase, sql, startServer, type TestServer } from './helpers.js'

const available = await databaseAvailable()

/** Un scrutin numărat: chei, eligibili, voturi, închidere și decriptarea tuturor trustees. */
async function talliedElection(api: ApiClient, cnps: string[]) {
  const { election, trusteeTokens } = await api.createElection(electionInput({ title: 'Date personale' }))
  const { keys } = await submitAllTrusteeKeys(api, election.id, trusteeTokens)
  await api.importEligible(election.id, cnps.join('\n'))
  const opened = await api.openElection(election.id)
  for (const [i, cnp] of cnps.entries()) {
    const v = generateCredential()
    await api.registerOcr(election.id, { cnp, credentialPubkey: v.publicKey })
    await submitBallot(api, opened, v, prepareBallot(opened, v, i % 3))
  }
  await api.closeElection(election.id)
  const { aggregate } = await api.getTally(election.id)
  for (const [k, key] of keys.entries()) await api.submitPartialDecryption(election.id, trusteeTokens[k].token, partialDecrypt(key, aggregate!))
  return api.getElection(election.id)
}

describe('backend: datele personale (pseudonimul per scrutin și ștergerea GDPR)', { skip: !available }, () => {
  let s: TestServer
  before(async () => {
    await resetDatabase()
    s = await startServer()
  })
  after(async () => {
    await s?.close()
  })

  it('același CNP are pseudonime diferite la două scrutine; un scrutin vechi (protocolul 1) își păstrează amprenta', async () => {
    const cnp = generateCnp(Math.random)
    const a = (await s.api.createElection(electionInput({ title: 'Primul' }))).election
    const b = (await s.api.createElection(electionInput({ title: 'Al doilea' }))).election
    await s.api.importEligible(a.id, cnp)
    await s.api.importEligible(b.id, cnp)
    const key = s.config.cnpHmacKey
    const rows = await sql<{ election_id: string; cnp_hmac: string }>('SELECT election_id, cnp_hmac FROM eligible_voters WHERE election_id = ANY($1)', [
      [a.id, b.id],
    ])
    const of = (id: string) => rows.rows.find((r) => r.election_id === id)!.cnp_hmac
    assert.equal(of(a.id), cnpPseudonym(key, a.id, cnp))
    assert.equal(of(b.id), cnpPseudonym(key, b.id, cnp))
    assert.notEqual(of(a.id), of(b.id))
    assert.notEqual(of(a.id), cnpHmac(key, cnp))

    // un scrutin creat înainte de 1.0 (protocolul 1): amprenta veche, la import și la înregistrare
    const old = (await s.api.createElection(electionInput({ title: 'Vechi', trustees: [{ name: 'T' }] }))).election
    await sql('UPDATE elections SET protocol_version = 1 WHERE id = $1', [old.id])
    await s.api.importEligible(old.id, cnp)
    const legacy = await sql<{ cnp_hmac: string }>('SELECT cnp_hmac FROM eligible_voters WHERE election_id = $1', [old.id])
    assert.equal(legacy.rows[0].cnp_hmac, cnpHmac(key, cnp))
  })

  it('ștergerea: confirmată cu ID-ul, doar rolul comisie; registrul trece verificarea și după; nimic nu se mai poate pune înapoi', async () => {
    const cnps = Array.from({ length: 3 }, () => generateCnp(Math.random))
    const e = await talliedElection(s.api, cnps)
    assert.equal(e.status, 'tallied')
    assert.equal(e.purgedAt, null)
    assert.ok(e.purgeAvailableAt)
    const bundleBefore = await s.anonymous.getAuditBundle(e.id)

    await assert.rejects(s.api.purgeIdentityData(e.id, 'alt-id'), rejects(400, /ID-ul scrutinului/))
    await assert.rejects(s.anonymous.purgeIdentityData(e.id, e.id), rejects(401))
    const observer = await s.api.createMember({ name: 'Observator', role: 'observator' })
    await assert.rejects(s.as(observer.token).purgeIdentityData(e.id, e.id), rejects(403))

    const purged = await s.api.purgeIdentityData(e.id, e.id)
    assert.ok(purged.purgedAt)
    // participarea se afișează în continuare, cu numărul eligibililor de dinainte
    assert.equal(purged.stats.eligible, 3)
    const left = await sql<{ n: number }>(
      `SELECT (SELECT count(*)::int FROM eligible_voters WHERE election_id = $1) + (SELECT count(*)::int FROM registrations WHERE election_id = $1 AND cnp_hmac IS NOT NULL) AS n`,
      [e.id],
    )
    assert.equal(left.rows[0].n, 0)

    // pachetul de audit: același registru, aceleași înregistrări publice, plus ștergerea în jurnal; totul trece
    const bundleAfter = await s.anonymous.getAuditBundle(e.id)
    assert.deepEqual(bundleAfter.board, bundleBefore.board)
    assert.deepEqual(bundleAfter.registrations, bundleBefore.registrations)
    assert.equal(bundleAfter.auditLog.at(-1)!.action, 'election.purge')
    assert.deepEqual(JSON.parse(bundleAfter.auditLog.at(-1)!.payload), { eligibleDeleted: 3, registrationsUnlinked: 3 })
    assert.deepEqual(checkAuditChain(e.id, bundleAfter.auditLog), [])
    const report = await verifyElection(bundleAfter)
    assert.equal(report.ok, true, JSON.stringify(report.steps.filter((x) => x.status === 'fail')))

    await assert.rejects(s.api.purgeIdentityData(e.id, e.id), rejects(409, /deja/))
    await assert.rejects(s.api.checkElectronicVoters(e.id, cnps.join('\n')), rejects(409, /șterse/))
    await assert.rejects(sql("INSERT INTO eligible_voters (election_id, cnp_hmac) VALUES ($1, 'x')", [e.id]), /au fost șterse/)
    await assert.rejects(sql("UPDATE registrations SET cnp_hmac = 'x' WHERE election_id = $1", [e.id]), /au fost șterse/)
    await assert.rejects(sql('UPDATE elections SET purged_at = NULL WHERE id = $1', [e.id]), /definitivă/)
  })

  it('înainte de rezultat sau de perioada de contestații, ștergerea e refuzată, cu data de la care se poate', async () => {
    const strict = await startServer({ purgeAfterHours: 72 })
    try {
      const { election, trusteeTokens } = await strict.api.createElection(electionInput({ title: 'Încă deschis', trustees: [{ name: 'T' }] }))
      await assert.rejects(strict.api.purgeIdentityData(election.id, election.id), rejects(409, /după rezultat/))
      void trusteeTokens
      const e = await talliedElection(strict.api, [generateCnp(Math.random)])
      const refused = await strict.api.purgeIdentityData(e.id, e.id).catch((err: Error) => err)
      assert.ok(refused instanceof Error)
      assert.match(refused.message, /Perioada de contestații nu s-a încheiat: datele se pot șterge de la \d{4}-/)
      assert.ok(Date.parse(e.purgeAvailableAt!) - Date.now() > 71 * 3600_000)
    } finally {
      await strict.close()
    }
  })
})
