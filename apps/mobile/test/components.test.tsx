// Aplicația, pe serverul integrat (fără rețea): acțiunea principală după stare, profilul din buletin și
// înscrierea dintr-o atingere, adresa serverului, gruparea scrutinelor, alegerea pe mai multe scrutine,
// verificarea alegerii (cu criptotextele care pleacă spre server), ștampila „VOTAT” pe buletin și la
// confirmare, aspectul (zi și noapte, fontul), rezultatul pe scrutine, participarea cu cvorumul, hook-ul
// comun și amintirile.

import { describe, expect, it, jest } from '@jest/globals'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import type { ReactNode } from 'react'
import { Text, Vibration } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { generateCredential } from '@evoting/crypto'
import {
  ApiError,
  api,
  base64ToBytes,
  buildTd1,
  bytesToBase64,
  contestGroups,
  demoTools,
  dg1FromMrz,
  parseMrz,
  prepareBallot,
  submitBallot,
  type ChipEvidence,
  type Election,
} from '../src/api'
import { checkServerUrl, isPrivateHost } from '../src/api/config'
import { CandidateList } from '../src/components/election/CandidateList'
import { actionPlan } from '../src/components/election/PrimaryAction'
import { ResultCard } from '../src/components/election/ResultCard'
import { Turnout } from '../src/components/election/Turnout'
import { IdentityCard } from '../src/components/identity/IdentityCard'
import { BallotReview } from '../src/components/vote/BallotReview'
import { CandidateOption } from '../src/components/vote/CandidateOption'
import { CipherPreview } from '../src/components/vote/CipherPreview'
import { VoteSuccess } from '../src/components/vote/VoteSuccess'
import { groupElections, timingText } from '../src/lib/election-view'
import { friendlyError } from '../src/lib/errors'
import { reminderTimes } from '../src/lib/notifications'
import {
  activeAuthBlocked,
  fullName,
  identityFromMrz,
  manualIdentity,
  maskCnp,
  NeedsChipError,
  NeedsLiveChipError,
  needsLiveChip,
  registerWithChipChallenge,
  registerWithProfile,
} from '../src/lib/profile'
import { dark, fontFamilyFor, light, resolveScheme, ThemeProvider } from '../src/lib/theme'
import { useAsync } from '../src/lib/useAsync'
import { Text as AppText } from '../src/components/ui/Text'

const HOUR = 3600_000

/** Ecranele cu butoane fixate jos au nevoie de marginile sigure ale ecranului (în aplicație le dă Expo Router). */
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }
const withSafeArea = ({ children }: { children: ReactNode }) => <SafeAreaProvider initialMetrics={metrics}>{children}</SafeAreaProvider>

/** Un scrutin cu două scrutine pe buletin, revot permis, deschis, cu chei generate în aplicație. */
async function twoContests(over: { requireNfc?: boolean } = {}): Promise<Election> {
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
    ...over,
  })
  await demoTools!.simulateTrusteeKeys(election.id)
  await api.importEligible(election.id, '5040312170018\n6050101400015\n1960101400011')
  return api.openElection(election.id)
}

const receipt = { seq: 1, trackingCode: 'a'.repeat(64), ballotHash: 'b'.repeat(64), receivedAt: new Date().toISOString() }

/** Un buletin electronic (CEI) „citit de pe cip”: DG1 cu MRZ-ul; SOD-ul îl verifică doar serverul real. */
const chipIdentity = (cnp: string, evidence?: ChipEvidence) => {
  const mrz = buildTd1({ surname: 'Ionescu', givenNames: 'Maria Ana', documentNumber: 'XB123456', cnp, sex: 'F', expiry: '351231' })
  return identityFromMrz(parseMrz(mrz)!, 'nfc', { dg1: bytesToBase64(dg1FromMrz(mrz)), sod: '', can: '123456', ...(evidence ? { evidence } : {}) })
}

describe('aplicația', () => {
  it('acțiunea principală: „Votează” (înscrierea se face singură), revot, cip cerut, anulare, rezultat', async () => {
    const e = await twoContests()
    expect(actionPlan(e, {}, false).buttons.map((b) => b.action)).toEqual(['vote'])
    expect(actionPlan(e, { receipt }, false).buttons.map((b) => b.action)).toEqual(['verify', 'revote'])
    expect(actionPlan({ ...e, allowRevote: false }, { receipt }, false).buttons.map((b) => b.action)).toEqual(['verify'])
    // scrutin „doar NFC”, profil fără cip: întâi cipul
    const chip = actionPlan({ ...e, requireNfc: true }, {}, true)
    expect(chip.buttons.map((b) => b.action)).toEqual(['chip'])
    expect(chip.notice?.text).toMatch(/cartea electronică/)
    // în configurare: înscrierea de acum e opțională
    expect(actionPlan({ ...e, status: 'draft' }, {}, false).buttons.map((b) => b.action)).toEqual(['register'])
    expect(actionPlan({ ...e, status: 'draft' }, { registration: {} as never }, false).notice?.text).toMatch(/Ești înscris/)
    const cancelled = actionPlan({ ...e, status: 'cancelled', cancellation: { at: e.opensAt, reason: 'Eroare pe buletin' } }, {}, false)
    expect(cancelled.notice?.text).toMatch(/anulat de comisie\. Motivul: Eroare pe buletin/)
    expect(cancelled.buttons).toHaveLength(0)
    expect(actionPlan({ ...e, status: 'tallied' }, { receipt }, false).buttons.map((b) => b.action)).toEqual(['verify'])
    // Active Authentication obligatorie, iar cipul din profil nu are DG15: fără buton, cu explicația
    const blocked = actionPlan({ ...e, requireNfc: true, activeAuthentication: 'required' }, {}, false, true)
    expect(blocked.buttons).toHaveLength(0)
    expect(blocked.notice?.text).toMatch(/DG15 lipsește/)
  })

  it('profilul din buletin: înscrierea dintr-o atingere, cu cip sau fără; „doar NFC” cere cipul', async () => {
    const e = await twoContests()
    const optical = manualIdentity('Popescu', 'Andrei', '5040312170018')
    const { credential, registration } = await registerWithProfile(api, e, optical)
    expect(registration.trustLevel).toBe('optic')
    // votul cu cheia din înscriere ajunge pe board
    const r = await submitBallot(api, e, credential, prepareBallot(e, credential, [0, 2]))
    expect(r.seq).toBe(1)

    const nfcOnly = await twoContests({ requireNfc: true })
    await expect(registerWithProfile(api, nfcOnly, optical)).rejects.toBeInstanceOf(NeedsChipError)
    // cip fără DG15 (din dovezile de la citire): ajung datele din profil; serverul integrat înscrie orice CNP valid
    const withoutAa = chipIdentity('6050101400023', { dataGroups: [1, 2, 14], activeAuthentication: 'unsupported' })
    expect(needsLiveChip(nfcOnly, withoutAa)).toBe(false)
    const withChip = await registerWithProfile(api, nfcOnly, withoutAa)
    expect(withChip.registration.trustLevel).toBe('criptografic')
    // cip cu DG15 sau profil vechi (fără dovezi): cipul trebuie citit din nou, la înscriere
    expect(needsLiveChip(nfcOnly, chipIdentity('6050101400023'))).toBe(true)
    await expect(registerWithProfile(api, nfcOnly, chipIdentity('6050101400023', { dataGroups: [1, 2, 15] }))).rejects.toBeInstanceOf(NeedsLiveChipError)
    expect(needsLiveChip(e, chipIdentity('6050101400023'))).toBe(false)
    expect(activeAuthBlocked({ ...nfcOnly, activeAuthentication: 'required' }, withoutAa)).toBe(true)
    expect(activeAuthBlocked(nfcOnly, withoutAa)).toBe(false)
  })

  it('„doar NFC”: cipul semnează provocarea serverului la înscriere; provocarea nu se poate refolosi', async () => {
    const nfcOnly = await twoContests({ requireNfc: true })
    const id = chipIdentity('6050101400031', { dataGroups: [1, 2, 15], activeAuthentication: 'done' })
    const seen: string[] = []
    // cititorul simulat: semnătura n-o verifică serverul integrat, dar provocarea trebuie să fie cea dată de server
    const reader = async (challenge: string) => {
      seen.push(challenge)
      return {
        dg1: id.chip!.dg1,
        sod: '',
        chip: { dataGroups: [1, 2, 15], dg15: 'AA==', activeAuthentication: 'done' as const, aaChallenge: challenge, aaSignature: 'AA==' },
      }
    }
    const { registration, read } = await registerWithChipChallenge(api, nfcOnly, reader)
    expect(registration.trustLevel).toBe('criptografic')
    expect(read.chip?.aaChallenge).toBe(seen[0])
    expect(base64ToBytes(seen[0])).toHaveLength(8)
    // a doua înscriere (alt CNP) primește altă provocare
    const other = chipIdentity('6050101400041', { dataGroups: [1, 2, 15] })
    await registerWithChipChallenge(api, nfcOnly, async (challenge) => ({ ...(await reader(challenge)), dg1: other.chip!.dg1 }))
    expect(seen[1]).not.toBe(seen[0])
    // erorile serverului despre provocare, pe înțeles
    expect(friendlyError(new ApiError(400, '…', 'AA_UNSUPPORTED'))).toMatch(/DG15 lipsește/)
    expect(friendlyError(new ApiError(400, '…', 'AA_CHALLENGE_INVALID'))).toMatch(/expirat sau a fost deja folosit/)
  })

  it('buletinul din profil: numele, CNP-ul ascuns și nivelul de verificare', async () => {
    const id = chipIdentity('6050101400023')
    expect(fullName(id)).toBe('Maria Ana Ionescu')
    expect(maskCnp(id.cnp)).toBe('6••••••••0023')
    await render(<IdentityCard identity={id} />)
    expect(screen.getByText('Maria Ana Ionescu')).toBeTruthy()
    expect(screen.getByText('6••••••••0023')).toBeTruthy()
    expect(screen.getByText('Verificat cu cipul (NFC)')).toBeTruthy()
    expect(screen.queryByText('6050101400023')).toBeNull()
  })

  it('adresa serverului: HTTPS pe internet, HTTP doar în rețeaua locală', () => {
    expect(checkServerUrl('vot.universitate.ro')).toEqual({ ok: true, url: 'https://vot.universitate.ro' })
    expect(checkServerUrl('https://vot.universitate.ro/api/')).toEqual({ ok: true, url: 'https://vot.universitate.ro/api' })
    expect(checkServerUrl('http://192.168.1.20:3000')).toEqual({ ok: true, url: 'http://192.168.1.20:3000' })
    expect(checkServerUrl('http://vot.universitate.ro').ok).toBe(false)
    expect(checkServerUrl('ftp://x').ok).toBe(false)
    expect(isPrivateHost('172.20.0.5')).toBe(true)
    expect(isPrivateHost('172.32.0.5')).toBe(false)
    expect(isPrivateHost('8.8.8.8')).toBe(false)
  })

  it('ecranul principal: deschise de votat întâi, apoi votate, viitoare și încheiate; timpul pe înțeles', async () => {
    const list = await api.listElections()
    const open = list.find((e) => e.status === 'open')!
    const groups = groupElections(list, { [open.id]: { receipt } })
    expect(groups.voted.map((e) => e.id)).toContain(open.id)
    expect(groups.toVote.map((e) => e.id)).not.toContain(open.id)
    expect(groups.upcoming.every((e) => e.status === 'draft')).toBe(true)
    expect(groups.finished.some((e) => e.status === 'tallied')).toBe(true)
    const now = Date.parse('2026-12-03T10:00:00Z')
    expect(timingText({ status: 'open', opensAt: '2026-12-01T10:00:00Z', closesAt: '2026-12-05T10:00:00Z' }, now)).toBe('Se închide peste 2 zile')
    expect(timingText({ status: 'tallied', opensAt: '', closesAt: '' }, now)).toBe('Rezultatul e publicat')
  })

  it('erorile serverului, pe înțeles', async () => {
    const e = await twoContests()
    const err = await api.registerOcr('consultare-liga-2026', { cnp: '5040312170018', credentialPubkey: generateCredential().publicKey }).catch((x) => x)
    expect(friendlyError(err)).toMatch(/nu mai e deschis/)
    expect(friendlyError(new NeedsChipError())).toMatch(/cartea electronică/)
    // codurile stabile ale serverului: documentul revocat de stat (CRL) și CRL-ul lipsă
    expect(friendlyError(new ApiError(400, 'Passive Authentication a eșuat: …', 'PA_DSC_REVOKED'))).toMatch(/statul a revocat certificatul/)
    expect(friendlyError(new ApiError(400, 'Passive Authentication a eșuat: …', 'PA_CRL_MISSING'))).toMatch(/nu poate verifica acum/)
    expect(e.status).toBe('open')
  })

  it('lista candidaților e grupată pe scrutine și spune că revotul e permis', async () => {
    const e = await twoContests()
    await render(<CandidateList election={e} />)
    expect(screen.getByText('Consiliul Facultății')).toBeTruthy()
    expect(screen.getByText('Senatul')).toBeTruthy()
    expect(screen.getByText(/contează ultimul tău vot/)).toBeTruthy()
  })

  it('opțiunea de vot se alege prin atingere; căsuța aleasă are ștampila „VOTAT”', async () => {
    const onSelect = jest.fn()
    const ana = { id: 'c', name: 'Ana', description: 'Calculatoare', position: 0, kind: 'candidate' as const, contest: 0 }
    const view = await render(<CandidateOption candidate={ana} selected={false} onSelect={onSelect} />)
    expect(screen.queryByText('VOTAT', { includeHiddenElements: true })).toBeNull()
    await fireEvent.press(screen.getByText('Ana'))
    expect(onSelect).toHaveBeenCalled()
    await view.rerender(<CandidateOption candidate={ana} selected onSelect={onSelect} />)
    expect(screen.getByText('VOTAT', { includeHiddenElements: true })).toBeTruthy()
    expect(screen.getByRole('radio', { checked: true })).toBeTruthy()
  })

  it('aspectul: automat după telefon, sau ales luminos ori întunecat; textul ia culoarea paletei', async () => {
    expect(resolveScheme('system', 'dark')).toBe('dark')
    expect(resolveScheme('system', 'light')).toBe('light')
    expect(resolveScheme('system', null)).toBe('light')
    expect(resolveScheme('light', 'dark')).toBe('light')
    expect(resolveScheme('dark', 'light')).toBe('dark')
    // fiecare greutate cerută în stil își alege fișierul de font
    expect(fontFamilyFor('800', false)).toBe('Atkinson-ExtraBold')
    expect(fontFamilyFor(undefined, false)).toBe('Atkinson-Regular')
    expect(fontFamilyFor('700', true)).toBe('AtkinsonMono-Bold')

    await render(
      <ThemeProvider initialPref="dark">
        <AppText>Noaptea</AppText>
      </ThemeProvider>,
    )
    expect(screen.getByText('Noaptea')).toHaveStyle({ color: dark.ink, fontFamily: 'Atkinson-Regular' })
    await render(
      <ThemeProvider initialPref="light">
        <AppText style={{ fontWeight: '700' }}>Ziua</AppText>
      </ThemeProvider>,
    )
    expect(screen.getByText('Ziua')).toHaveStyle({ color: light.ink, fontFamily: 'Atkinson-Bold' })
  })

  it('verificarea alegerii: câte o alegere per scrutin, criptarea în curs, apoi trimiterea', async () => {
    const e = await twoContests()
    const [g1, g2] = contestGroups(e)
    const cred = generateCredential()
    const ballot = prepareBallot(e, cred, [g1.candidates[1].position, g2.candidates[0].position])
    const onSubmit = jest.fn()
    const props = { election: e, selected: [g1.candidates[1], g2.candidates[0]], busy: false, revote: true, onSubmit, onAudit: jest.fn(), onBack: jest.fn() }
    const view = await render(<BallotReview {...props} prepared={null} />, { wrapper: withSafeArea })
    expect(screen.getByText('Bogdan')).toBeTruthy()
    expect(screen.getByText('Corina')).toBeTruthy()
    expect(screen.getByText(/Se criptează votul pe telefon/)).toBeTruthy()
    await fireEvent.press(screen.getByText('Trimite votul'))
    expect(onSubmit).not.toHaveBeenCalled()

    await view.rerender(<BallotReview {...props} prepared={{ ballot, ms: 420 }} />)
    expect(screen.getByText('Votul e criptat și gata de trimis')).toBeTruthy()
    expect(screen.getByText(/contează doar ultimul tău vot/)).toBeTruthy()
    await fireEvent.press(screen.getByText('Detalii tehnice'))
    expect(screen.getByText(/câte o dovadă că suma e 1 în fiecare din cele 2 scrutine/)).toBeTruthy()
    await fireEvent.press(screen.getByText('Trimite votul'))
    expect(onSubmit).toHaveBeenCalled()
  })

  it('„Ce primește serverul”: începutul criptotextelor reale, nu numele ales; „Ai votat!” cu vibrație', async () => {
    const e = await twoContests()
    const [g1, g2] = contestGroups(e)
    const { ballot } = prepareBallot(e, generateCredential(), [g1.candidates[0].position, g2.candidates[1].position])
    jest.useFakeTimers()
    try {
      await render(<CipherPreview ballot={ballot} options={e.candidates.length} />)
      // cifrele amestecate se așază pe valorile adevărate în mai puțin de o secundă
      await act(async () => {
        jest.advanceTimersByTime(2000)
      })
      expect(screen.getByText('Ce primește serverul')).toBeTruthy()
      for (const c of ballot.ciphertexts) expect(screen.getByText(new RegExp(`${c.a.slice(0, 12)} ${c.b.slice(0, 12)}`))).toBeTruthy()
      expect(screen.queryByText(/Ana|Dan/)).toBeNull()
    } finally {
      jest.useRealTimers()
    }

    await render(
      <VoteSuccess>
        <Text>Ai votat!</Text>
      </VoteSuccess>,
    )
    expect(screen.getByText('Ai votat!')).toBeTruthy()
    expect(screen.getByText('VOTAT', { includeHiddenElements: true })).toBeTruthy()
    // telefonul vibrează când ștampila atinge hârtia, la sfârșitul animației
    await waitFor(() => expect(Vibration.vibrate).toHaveBeenCalled())
  })

  it('participarea: câți au votat din lista alegătorilor și cât mai lipsește pentru cvorum', async () => {
    const e = await twoContests()
    await demoTools!.simulateVoters(e.id, 1)
    await render(<Turnout election={await api.getElection(e.id)} />)
    expect(screen.getByText('Participare')).toBeTruthy()
    // 3 pe listă, cvorumul implicit e o treime + 1, adică 2 alegători
    expect(screen.getByText('1 din 3 alegători a votat. Pentru cvorum mai trebuie 1 alegător.')).toBeTruthy()

    await demoTools!.simulateVoters(e.id, 1)
    await render(<Turnout election={await api.getElection(e.id)} />)
    expect(screen.getByText('2 din 3 alegători au votat. Cvorumul e atins.')).toBeTruthy()
  })

  it('rezultatul publicat, pe scrutine, după încheierea votului la cerere', async () => {
    const e = await twoContests()
    await demoTools!.simulateVoters(e.id, 3)
    const tallied = await demoTools!.closeAndTally(e.id)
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
