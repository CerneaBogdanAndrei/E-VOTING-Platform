// Verificarea finală automată (pe serverul integrat): după numărare, chitanța e verificată în registrul închis și
// verificatorul public rulează singur; rezultatul ajunge în sesiune, iar cardul spune „Votul tău a fost numărat”.

import { describe, expect, it } from '@jest/globals'
import { render, screen } from '@testing-library/react-native'
import { generateCredential } from '@evoting/crypto'
import { api, demoTools, prepareBallot, submitBallot } from '../src/api'
import { FinalCheckCard } from '../src/components/election/FinalCheckCard'
import { pendingChecks, runFinalChecks } from '../src/lib/final-checks'
import type { VoterSession } from '../src/lib/session'
import { ThemeProvider } from '../src/lib/theme'

const HOUR = 3600_000

describe('verificarea finală după numărare', () => {
  it('rulează doar la scrutinele numărate; rezultatul „numărat” se păstrează; o chitanță greșită e semnalată', async () => {
    const { election } = await api.createElection({
      title: 'Verificarea finală',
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
    const registration = await api.registerOcr(election.id, { cnp: '5040312170018', credentialPubkey: voter.publicKey })
    const receipt = await submitBallot(api, opened, voter, prepareBallot(opened, voter, 1))

    const sessions: Record<string, VoterSession> = {
      [election.id]: { registration, receipt },
      'fara-vot': { registration },
    }
    const saved: Record<string, Partial<VoterSession>> = {}
    const save = (id: string, patch: Partial<VoterSession>) => (saved[id] = patch)
    expect(pendingChecks(sessions)).toEqual([election.id])

    // cu votul încă deschis: nimic de păstrat, se reîncearcă data viitoare
    expect(await runFinalChecks(api, sessions, save)).toBe(0)
    expect(saved).toEqual({})

    await demoTools!.closeAndTally(election.id)
    expect(await runFinalChecks(api, sessions, save)).toBe(1)
    const check = saved[election.id].finalCheck!
    expect(check.counted).toBe(true)
    expect(check.seq).toBe(receipt.seq)
    expect(pendingChecks({ [election.id]: { receipt, finalCheck: check } })).toEqual([])

    // o chitanță care nu e în registru: verificarea finală o semnalează
    const wrong = { ...receipt, trackingCode: 'f'.repeat(64) }
    await runFinalChecks(api, { [election.id]: { receipt: wrong } }, save)
    expect(saved[election.id].finalCheck!.status).toBe('missing')

    await render(
      <ThemeProvider initialPref="light">
        <FinalCheckCard check={check} running={false} onDetails={() => undefined} />
      </ThemeProvider>,
    )
    expect(screen.getByText('Votul tău a fost numărat')).toBeTruthy()
    expect(screen.getByText('Vezi detaliile')).toBeTruthy()
  })
})
