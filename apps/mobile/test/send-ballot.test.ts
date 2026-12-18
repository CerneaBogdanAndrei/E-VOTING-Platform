// Trimiterea votului cu un răspuns pierdut (pe serverul integrat): votul a ajuns, dar telefonul primește un timeout;
// chitanța se recuperează din registru, iar „Reîncearcă” verifică întâi și nu mai trimite nimic.

import { describe, expect, it } from '@jest/globals'
import { generateCredential } from '@evoting/crypto'
import { ApiError, api, demoTools, prepareBallot, type ApiClient } from '../src/api'
import { alreadyCast, sendBallot } from '../src/lib/send-ballot'

const HOUR = 3600_000

describe('trimiterea votului', () => {
  it('răspunsul pierdut după ce votul a ajuns: chitanța din registru; „Reîncearcă” nu mai trimite', async () => {
    const { election } = await api.createElection({
      title: 'Răspuns pierdut',
      opensAt: new Date(Date.now() - HOUR).toISOString(),
      closesAt: new Date(Date.now() + 24 * HOUR).toISOString(),
      candidates: [
        { name: 'Ana', description: '' },
        { name: 'Bogdan', description: '' },
      ],
      trustees: [{ name: 'T1' }],
    })
    await demoTools!.simulateTrusteeKeys(election.id)
    await api.importEligible(election.id, '5040312170018')
    const opened = await api.openElection(election.id)
    const voter = generateCredential()
    await api.registerOcr(election.id, { cnp: '5040312170018', credentialPubkey: voter.publicKey })
    const prepared = prepareBallot(opened, voter, 0)

    // serverul primește votul, dar răspunsul se pierde (timeout)
    let sent = 0
    const lost: ApiClient = {
      ...api,
      castBallot: async (...args) => {
        sent++
        await api.castBallot(...args)
        throw new ApiError(0, 'Serverul nu a răspuns în 30 de secunde', 'TIMEOUT')
      },
    }
    expect(await alreadyCast(api, election.id, voter, prepared)).toBeNull()
    const receipt = await sendBallot(lost, opened, voter, prepared)
    expect(sent).toBe(1)
    expect(receipt.seq).toBe(1)
    expect(receipt.ballotHash).toBe((await api.getBoard(election.id))[0].ballotHash)

    // „Reîncearcă”: votul e deja în registru, deci nu se mai trimite nimic
    const again = await sendBallot(lost, opened, voter, prepared, { checkFirst: true })
    expect(again).toEqual(receipt)
    expect(sent).toBe(1)
    expect(await api.getBoard(election.id)).toHaveLength(1)

    // un vot care chiar nu a ajuns: eroarea rămâne (aplicația arată „Reîncearcă”)
    const other = generateCredential()
    await api.importEligible(election.id, '6050101400015')
    await api.registerOcr(election.id, { cnp: '6050101400015', credentialPubkey: other.publicKey })
    const down: ApiClient = { ...api, castBallot: async () => Promise.reject(new ApiError(0, 'fără rețea', 'TIMEOUT')) }
    await expect(sendBallot(down, opened, other, prepareBallot(opened, other, 1))).rejects.toMatchObject({ code: 'TIMEOUT' })
  })
})
