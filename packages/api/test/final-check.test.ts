// Verificarea finală, pe care aplicația o face singură după numărare: votul numărat, votul înlocuit la revot, codul
// lipsă din registru și scrutinul încă nenumărat.

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { generateCredential } from '@evoting/crypto'
import { createMockBackend, finalCheck, prepareBallot, submitBallot, type CreateElectionInput } from '../src/index.js'

const HOUR = 3600_000
const input = (over: Partial<CreateElectionInput> = {}): CreateElectionInput => ({
  title: 'Verificarea finală',
  opensAt: new Date(Date.now() - HOUR).toISOString(),
  closesAt: new Date(Date.now() + 24 * HOUR).toISOString(),
  candidates: [
    { name: 'Ana', description: '' },
    { name: 'Bogdan', description: '' },
  ],
  trustees: [{ name: 'T1' }],
  ...over,
})

describe('verificarea finală după numărare', () => {
  it('numărat; înlocuit la revot; cod lipsă; încă nenumărat', { timeout: 120_000 }, async () => {
    const { client: api, tools } = createMockBackend({ latency: false, seedVoters: { open: 1, tallied: 1 } })
    const { election } = await api.createElection(input({ allowRevote: true }))
    await tools.simulateTrusteeKeys(election.id)
    await api.importEligible(election.id, '5040312170018\n6050101400015')
    const opened = await api.openElection(election.id)
    const ana = generateCredential()
    const bogdan = generateCredential()
    await api.registerOcr(election.id, { cnp: '5040312170018', credentialPubkey: ana.publicKey })
    await api.registerOcr(election.id, { cnp: '6050101400015', credentialPubkey: bogdan.publicKey })
    const first = await submitBallot(api, opened, ana, prepareBallot(opened, ana, 0))
    const second = await submitBallot(api, opened, ana, prepareBallot(opened, ana, 1))
    const other = await submitBallot(api, opened, bogdan, prepareBallot(opened, bogdan, 1))

    // înainte de numărare: votul e pe registru, dar rezultatul nu e publicat
    const early = await finalCheck(api, election.id, other)
    assert.equal(early.status, 'not-tallied')
    assert.equal(early.counted, false)

    await tools.closeAndTally(election.id)
    const counted = await finalCheck(api, election.id, second, {}, new Date('2026-12-17T12:00:00Z'))
    assert.deepEqual(
      { status: counted.status, counted: counted.counted, seq: counted.seq, at: counted.at },
      { status: 'counted', counted: true, seq: second.seq, at: '2026-12-17T12:00:00.000Z' },
    )
    assert.match(counted.detail, /verificatorul public trece/)
    const replaced = await finalCheck(api, election.id, first)
    assert.equal(replaced.status, 'replaced')
    assert.equal(replaced.replacedBy, second.seq)
    const missing = await finalCheck(api, election.id, { trackingCode: 'f'.repeat(64), ballotHash: 'e'.repeat(64) })
    assert.equal(missing.status, 'missing')
    assert.equal((await finalCheck(api, election.id, other)).counted, true)
  })
})
