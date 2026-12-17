// Securitatea panoului comisiei, pe PostgreSQL real: sesiunile cu expirare (token-ul membrului doar la intrare) și
// confirmarea dublă (închiderea, anularea și ștergerea datelor cerute de un membru și aprobate de altul).

import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { after, before, describe, it } from 'node:test'
import { createHttpClient, generateCnp, submitAllTrusteeKeys } from '@evoting/api'
import { databaseAvailable, ADMIN_TOKEN, electionInput, rejects, resetDatabase, sql, startServer, type TestServer } from './helpers.js'

const available = await databaseAvailable()
const hashOf = (token: string) => createHash('sha256').update(token).digest('hex')

describe('backend: sesiunile comisiei și confirmarea dublă', { skip: !available }, () => {
  let s: TestServer
  before(async () => {
    await resetDatabase()
    s = await startServer({ dualControl: true })
  })
  after(async () => {
    await s?.close()
  })

  it('sesiunile: token-ul membrului doar la intrare; sesiunea expiră, se închide la ieșire și la revocare', async () => {
    const session = await s.anonymous.adminLogin(ADMIN_TOKEN)
    assert.match(session.token, /^cs_[0-9a-f]{64}$/)
    assert.equal(session.admin.id, 'root')
    await assert.rejects(s.anonymous.adminLogin('ghicit'), rejects(401))
    // token-ul membrului (sau ADMIN_TOKEN) trimis direct pe o rută e refuzat: doar sesiunea merge
    const raw = createHttpClient(s.url, { getAdminToken: () => ADMIN_TOKEN })
    await assert.rejects(raw.listMembers(), rejects(401, /Sesiunea/))
    const viaSession = createHttpClient(s.url, { getAdminToken: () => session.token })
    const check = await viaSession.checkAdmin()
    assert.equal(check.dualControl, true)
    // în bază: doar hash-ul token-ului de sesiune
    const stored = await sql<{ token_hash: string }>('SELECT token_hash FROM commission_sessions')
    assert.ok(stored.rows.every((r) => r.token_hash !== session.token && /^[0-9a-f]{64}$/.test(r.token_hash)))

    // expirarea după inactivitate și limita de 12 ore de la intrare
    const second = await s.anonymous.adminLogin(ADMIN_TOKEN)
    const viaSecond = createHttpClient(s.url, { getAdminToken: () => second.token })
    await sql("UPDATE commission_sessions SET expires_at = now() - interval '1 second' WHERE token_hash = $1", [hashOf(second.token)])
    await assert.rejects(viaSecond.checkAdmin(), rejects(401))
    const third = await s.anonymous.adminLogin(ADMIN_TOKEN)
    await sql("UPDATE commission_sessions SET created_at = now() - interval '13 hours' WHERE token_hash = $1", [hashOf(third.token)])
    await assert.rejects(createHttpClient(s.url, { getAdminToken: () => third.token }).checkAdmin(), rejects(401))

    // ieșirea
    await viaSession.adminLogout()
    await assert.rejects(viaSession.checkAdmin(), rejects(401))

    // revocarea membrului îi închide sesiunile
    const member = await s.api.createMember({ name: 'Ion Vlad', role: 'comisie' })
    const memberSession = await s.anonymous.adminLogin(member.token)
    const viaMember = createHttpClient(s.url, { getAdminToken: () => memberSession.token })
    assert.equal((await viaMember.checkAdmin()).name, 'Ion Vlad')
    await s.api.revokeMember(member.id)
    await assert.rejects(viaMember.checkAdmin(), rejects(401))
    await assert.rejects(s.anonymous.adminLogin(member.token), rejects(401))
  })

  it('confirmarea dublă: închiderea cerută de un membru, aprobată de altul; ambii în jurnal', async () => {
    const { election, trusteeTokens } = await s.api.createElection(electionInput({ title: 'Patru ochi' }))
    await submitAllTrusteeKeys(s.api, election.id, trusteeTokens)
    await s.api.importEligible(election.id, generateCnp(Math.random))
    await s.api.openElection(election.id)
    const maria = await s.api.createMember({ name: 'Maria Pop', role: 'comisie' })
    const observer = await s.api.createMember({ name: 'Observator', role: 'observator' })
    const asMaria = s.as(maria.token)

    // direct nu se mai poate
    await assert.rejects(s.api.closeElection(election.id), rejects(409, /al doilea membru/))
    await assert.rejects(s.api.cancelElection(election.id, 'Un motiv destul de lung'), rejects(409, /al doilea membru/))

    const request = await s.api.requestAction(election.id, { action: 'close' })
    assert.equal(request.status, 'pending')
    assert.equal(request.requestedBy.name, 'Administrator')
    await assert.rejects(s.api.requestAction(election.id, { action: 'close' }), rejects(409, /deja o cerere/))
    await assert.rejects(s.api.approveAction(election.id, request.id), rejects(403, /alt membru/))
    await assert.rejects(s.as(observer.token).approveAction(election.id, request.id), rejects(403))
    await assert.rejects(s.as(observer.token).requestAction(election.id, { action: 'close' }), rejects(403))
    assert.equal((await s.api.getElection(election.id)).status, 'open')

    const closed = await asMaria.approveAction(election.id, request.id)
    assert.equal(closed.status, 'closed')
    await assert.rejects(asMaria.approveAction(election.id, request.id), rejects(409, /hotărâtă/))
    const listed = await s.api.listActions(election.id)
    assert.equal(listed[0].status, 'approved')
    assert.equal(listed[0].decidedBy?.name, 'Maria Pop')

    const log = (await s.anonymous.getAuditBundle(election.id)).auditLog
    const actions = log.map((e) => `${e.actor} ${e.action}`)
    assert.ok(actions.includes('comisie:Administrator action.requested'))
    assert.ok(actions.includes('comisie:Maria Pop action.approved'))
    const closeEntry = log.find((e) => e.action === 'election.close')!
    assert.equal(closeEntry.actor, 'comisie:Maria Pop')
    assert.deepEqual(
      { requestedBy: JSON.parse(closeEntry.payload).requestedBy, approvedBy: JSON.parse(closeEntry.payload).approvedBy },
      { requestedBy: 'Administrator', approvedBy: 'Maria Pop' },
    )
  })

  it('cererile: validate la cerere; respinse, retrase sau expirate nu se mai pot aproba; două aprobări simultane execută o dată', async () => {
    const { election, trusteeTokens } = await s.api.createElection(electionInput({ title: 'Cereri' }))
    await submitAllTrusteeKeys(s.api, election.id, trusteeTokens)
    await s.api.importEligible(election.id, generateCnp(Math.random))
    await s.api.openElection(election.id)
    const a = s.as((await s.api.createMember({ name: 'A', role: 'comisie' })).token)
    const b = s.as((await s.api.createMember({ name: 'B', role: 'comisie' })).token)

    await assert.rejects(a.requestAction(election.id, { action: 'cancel', reason: 'x' }), rejects(400, /5 caractere/))
    await assert.rejects(a.requestAction(election.id, { action: 'purge', confirm: election.id }), rejects(409, /după rezultat/))
    await assert.rejects(a.requestAction(election.id, { action: 'altceva' as 'close' }), rejects(400))

    const cancel = await a.requestAction(election.id, { action: 'cancel', reason: 'Lista de candidați greșită' })
    assert.equal((await b.rejectAction(election.id, cancel.id)).status, 'rejected')
    await assert.rejects(b.approveAction(election.id, cancel.id), rejects(409))
    const withdrawn = await a.requestAction(election.id, { action: 'cancel', reason: 'Lista de candidați greșită' })
    assert.equal((await a.rejectAction(election.id, withdrawn.id)).status, 'withdrawn')

    const expired = await a.requestAction(election.id, { action: 'close' })
    await sql("UPDATE pending_actions SET expires_at = now() - interval '1 second' WHERE id = $1", [expired.id])
    await assert.rejects(b.approveAction(election.id, expired.id), rejects(409, /expirat/))
    assert.equal((await a.listActions(election.id)).find((x) => x.id === expired.id)?.status, 'expired')

    const close = await a.requestAction(election.id, { action: 'close' })
    const results = await Promise.allSettled([b.approveAction(election.id, close.id), s.api.approveAction(election.id, close.id)])
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1)
    assert.equal((await s.api.getElection(election.id)).status, 'closed')
    const closes = (await s.anonymous.getAuditBundle(election.id)).auditLog.filter((e) => e.action === 'election.close')
    assert.equal(closes.length, 1)
  })
})
