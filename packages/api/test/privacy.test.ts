// Serverul integrat, ca serverul real: pseudonimul CNP per scrutin și ștergerea datelor de identitate (GDPR),
// după care registrul trece verificarea în continuare.

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { cnpPseudonym, verifyElection } from '@evoting/crypto'
import { createMockBackend } from '../src/index.js'

describe('serverul integrat: datele personale', () => {
  it('ștergerea GDPR pe un scrutin numărat: confirmată cu ID-ul, definitivă; participarea rămâne, verificarea trece', { timeout: 120_000 }, async () => {
    const { client: api } = createMockBackend({ latency: false, seedVoters: { open: 1, tallied: 4 } })
    const tallied = (await api.listElections()).find((e) => e.status === 'tallied')!
    assert.ok(tallied.purgeAvailableAt)
    assert.equal(tallied.purgedAt, null)
    const eligible = tallied.stats.eligible
    await assert.rejects(api.purgeIdentityData(tallied.id, 'alt-id'), /ID-ul scrutinului/)
    const purged = await api.purgeIdentityData(tallied.id, tallied.id)
    assert.ok(purged.purgedAt)
    assert.equal(purged.stats.eligible, eligible)
    await assert.rejects(api.purgeIdentityData(tallied.id, tallied.id), /deja/)
    await assert.rejects(api.checkElectronicVoters(tallied.id, '5040312170018'), /șterse/)
    const bundle = await api.getAuditBundle(tallied.id)
    assert.equal(bundle.auditLog.at(-1)!.action, 'election.purge')
    assert.equal((await verifyElection(bundle)).ok, true)
    // un scrutin deschis nu se poate curăța
    const open = (await api.listElections()).find((e) => e.status === 'open')!
    await assert.rejects(api.purgeIdentityData(open.id, open.id), /după rezultat/)
  })

  it('pseudonimul depinde de scrutin (aceeași funcție ca pe serverul real)', () => {
    const key = '11'.repeat(32)
    assert.notEqual(cnpPseudonym(key, 'a', '1960523410012'), cnpPseudonym(key, 'b', '1960523410012'))
  })
})
