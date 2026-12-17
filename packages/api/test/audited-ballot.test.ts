// Buletinele auditate (provocarea Benaloh pe alt dispozitiv, ca în Helios): publicate de aplicație sub un cod scurt,
// verificate pe site după cod; o aplicație care minte rămâne vizibilă.

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { auditBallot, encryptBallot, generateCredential } from '@evoting/crypto'
import { createMockBackend, electionParams, formatAuditCode, generateCnp, newAuditCode, normalizeAuditCode } from '../src/index.js'

const HOUR = 3600_000
describe('buletinele auditate (Benaloh pe alt dispozitiv)', () => {
  it('publicat sub un cod scurt, găsit după cod (și cu cratimă sau litere mici), verificat; unul mincinos rămâne vizibil', { timeout: 60_000 }, async () => {
    const { client: api, tools } = createMockBackend({ latency: false, seedVoters: { open: 1, tallied: 1 } })
    const { election, trusteeTokens } = await api.createElection({
      title: 'Audit',
      opensAt: new Date(Date.now() - HOUR).toISOString(),
      closesAt: new Date(Date.now() + 24 * HOUR).toISOString(),
      candidates: [
        { name: 'A', description: '' },
        { name: 'B', description: '' },
        { name: 'C', description: '' },
      ],
      trustees: [{ name: 'T1' }],
    })
    void trusteeTokens
    await tools.simulateTrusteeKeys(election.id)
    await api.importEligible(election.id, generateCnp(Math.random))
    const draftBallot = { ciphertexts: [], secrets: { choice: 0, randomness: [] } }
    const opened = await api.openElection(election.id)
    const params = electionParams(opened)
    const honest = encryptBallot(params, 1, generateCredential().secretKey, generateCredential().publicKey)
    const published = await api.publishAuditedBallot(election.id, { ciphertexts: honest.ballot.ciphertexts, secrets: honest.secrets })
    assert.match(published.code, /^[23456789ABCDEFGHJKMNPQRSTVWXYZ]{8}$/)
    const typed = `${published.code.slice(0, 4).toLowerCase()}-${published.code.slice(4)}`
    const found = await api.getAuditedBallot(election.id, typed)
    const check = auditBallot(params, found.ciphertexts, found.secrets)
    assert.equal(check.ok, true)

    // o aplicație care minte: criptează B, dar declară A; serverul păstrează buletinul, iar verificarea îl prinde
    const liar = await api.publishAuditedBallot(election.id, { ciphertexts: honest.ballot.ciphertexts, secrets: { ...honest.secrets, choice: 0 } })
    assert.equal(auditBallot(params, (await api.getAuditedBallot(election.id, liar.code)).ciphertexts, { ...honest.secrets, choice: 0 }).ok, false)

    await assert.rejects(api.getAuditedBallot(election.id, 'ZZZZZZZZ'), /Nu există/)
    await assert.rejects(api.publishAuditedBallot(election.id, draftBallot), /invalid/)
    await api.closeElection(election.id)
    await assert.rejects(api.publishAuditedBallot(election.id, { ciphertexts: honest.ballot.ciphertexts, secrets: honest.secrets }), /deschis/)
  })

  it('codurile: alfabetul fără caractere care se confundă, normalizarea și formatul', () => {
    const codes = new Set(Array.from({ length: 200 }, () => newAuditCode()))
    assert.equal(codes.size, 200)
    for (const c of codes) assert.equal(normalizeAuditCode(formatAuditCode(c).toLowerCase()), c)
    assert.equal(normalizeAuditCode('ABCD-EFG0'), null)
    assert.equal(normalizeAuditCode('ABC'), null)
  })
})
