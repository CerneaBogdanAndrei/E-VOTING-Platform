// Componentele aplicației, randate cu React Native Testing Library pe backend-ul simulat (fără server):
// acțiunea principală după stare, alegerea pe mai multe scrutine, rezultatul pe scrutine, hook-ul comun.

import { describe, expect, it, jest } from '@jest/globals'
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { Text } from 'react-native'
import { api, contestGroups, mockTools, type Election } from '../src/api'
import { CandidateList } from '../src/components/election/CandidateList'
import { PrimaryAction } from '../src/components/election/PrimaryAction'
import { ResultCard } from '../src/components/election/ResultCard'
import { BallotReview } from '../src/components/vote/BallotReview'
import { CandidateOption } from '../src/components/vote/CandidateOption'
import { prepareBallot } from '../src/api'
import { generateCredential } from '@evoting/crypto'
import { useAsync } from '../src/lib/useAsync'
import { reminderTimes } from '../src/lib/notifications'

const HOUR = 3600_000

/** Un scrutin cu două scrutine pe buletin, revot permis, deschis, cu chei simulate. */
async function twoContests(): Promise<Election> {
  const { election } = await api.createElection({
    title: 'Consiliu și Senat',
    opensAt: new Date(Date.now() - HOUR).toISOString(),
    closesAt: new Date(Date.now() + 24 * HOUR).toISOString(),
    contests: [
      {
        title: 'Consiliul Facultății',
        candidates: [
          { name: 'Ana', description: 'Calculatoare' },
          { name: 'Bogdan', description: '' },
        ],
      },
      {
        title: 'Senatul',
        candidates: [
          { name: 'Corina', description: '' },
          { name: 'Dan', description: '' },
        ],
      },
    ],
    trustees: [{ name: 'T1' }],
    allowRevote: true,
  })
  await mockTools!.simulateTrusteeKeys(election.id)
  await api.importEligible(election.id, '5040312170018\n6050101400015\n1960101400011')
  return api.openElection(election.id)
}

describe('aplicația: componente', () => {
  it('acțiunea principală: înregistrare, vot, revot, anulare', async () => {
    const e = await twoContests()
    const go = jest.fn()
    const view = await render(<PrimaryAction election={e} session={{}} go={go} />)
    await fireEvent.press(screen.getByText('Înregistrează-te'))
    expect(go).toHaveBeenCalledWith('/scrutin/[id]/inregistrare')

    const receipt = { seq: 1, trackingCode: 'a'.repeat(64), ballotHash: 'b'.repeat(64), receivedAt: new Date().toISOString() }
    await view.rerender(<PrimaryAction election={e} session={{ receipt }} go={go} />)
    await fireEvent.press(screen.getByText('Votează din nou (contează ultimul vot)'))
    expect(go).toHaveBeenLastCalledWith('/scrutin/[id]/vot')

    await view.rerender(
      <PrimaryAction election={{ ...e, status: 'cancelled', cancellation: { at: e.opensAt, reason: 'Eroare pe buletin' } }} session={{}} go={go} />,
    )
    expect(screen.getByText(/Scrutinul a fost anulat de comisie\. Motivul: Eroare pe buletin/)).toBeTruthy()
    expect(screen.queryByText('Înregistrează-te')).toBeNull()
  })

  it('lista candidaților e grupată pe scrutine și spune că revotul e permis', async () => {
    const e = await twoContests()
    await render(<CandidateList election={e} />)
    expect(screen.getByText('Consiliul Facultății')).toBeTruthy()
    expect(screen.getByText('Senatul')).toBeTruthy()
    expect(screen.getByText(/contează ultimul tău vot/)).toBeTruthy()
  })

  it('opțiunea de vot se alege prin atingere', async () => {
    const onSelect = jest.fn()
    await render(
      <CandidateOption
        candidate={{ id: 'c', name: 'Ana', description: 'Calculatoare', position: 0, kind: 'candidate', contest: 0 }}
        selected={false}
        onSelect={onSelect}
      />,
    )
    await fireEvent.press(screen.getByText('Ana'))
    expect(onSelect).toHaveBeenCalled()
  })

  it('confirmarea arată câte o alegere pentru fiecare scrutin și politica de revot', async () => {
    const e = await twoContests()
    const [g1, g2] = contestGroups(e)
    const cred = generateCredential()
    const ballot = prepareBallot(e, cred, [g1.candidates[1].position, g2.candidates[0].position])
    const onSubmit = jest.fn()
    await render(
      <BallotReview
        election={e}
        selected={[g1.candidates[1], g2.candidates[0]]}
        prepared={{ ballot, ms: 42 }}
        busy={false}
        revote
        onSubmit={onSubmit}
        onAudit={jest.fn()}
        onBack={jest.fn()}
      />,
    )
    expect(screen.getByText('Bogdan')).toBeTruthy()
    expect(screen.getByText('Corina')).toBeTruthy()
    expect(screen.getByText(/câte o dovadă că suma e 1 în fiecare din cele 2 scrutine/)).toBeTruthy()
    expect(screen.getByText(/contează doar ultimul tău vot/)).toBeTruthy()
    await fireEvent.press(screen.getByText('Trimite votul'))
    expect(onSubmit).toHaveBeenCalled()
  })

  it('rezultatul publicat, pe scrutine, după numărare', async () => {
    const e = await twoContests()
    await mockTools!.simulateVoters(e.id, 3)
    await api.closeElection(e.id)
    const tallied = await mockTools!.simulateTally(e.id)
    await render(<ResultCard election={tallied} />)
    expect(await screen.findByText(/Din 3 buletine numărate/)).toBeTruthy()
    expect(screen.getByText('Consiliul Facultății')).toBeTruthy()
    expect(screen.getByText('Senatul')).toBeTruthy()
  })

  it('useAsync (comun cu site-ul): încarcă, arată eroarea și reîncarcă la cerere', async () => {
    let calls = 0
    function Probe() {
      const s = useAsync(async () => {
        calls++
        if (calls === 1) throw new Error('prima încercare pică')
        return 'gata'
      }, [])
      return <Text onPress={s.reload}>{s.loading ? 'se încarcă' : s.error ? s.error.message : s.data}</Text>
    }
    await render(<Probe />)
    expect(await screen.findByText('prima încercare pică')).toBeTruthy()
    await fireEvent.press(screen.getByText('prima încercare pică'))
    await waitFor(() => expect(screen.getByText('gata')).toBeTruthy())
  })

  it('amintirile: deschiderea (dacă e în viitor) și cu o oră înainte de închidere', () => {
    const now = Date.parse('2026-12-03T10:00:00Z')
    const draft = { title: 'S', status: 'draft' as const, opensAt: '2026-12-04T08:00:00Z', closesAt: '2026-12-06T18:00:00Z' }
    expect(reminderTimes(draft, now).map((r) => r.at.toISOString())).toEqual(['2026-12-04T08:00:00.000Z', '2026-12-06T17:00:00.000Z'])
    expect(reminderTimes({ ...draft, status: 'open' }, now)).toHaveLength(1)
    expect(reminderTimes({ ...draft, status: 'open', closesAt: '2026-12-03T10:30:00Z' }, now)).toHaveLength(0)
    expect(reminderTimes({ ...draft, status: 'tallied' }, now)).toHaveLength(0)
  })
})
