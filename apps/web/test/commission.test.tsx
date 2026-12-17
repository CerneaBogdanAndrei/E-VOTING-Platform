// Panoul comisiei, pe serverul integrat (intrat cu token-ul demonstrației): închiderea cu confirmare,
// token-urile trustees care nu se pierd, scoaterea din lista de eligibili, scrutinul „doar NFC” și membrii.

import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { generateCredential } from '@evoting/crypto'
import { ApiError, DEMO_ADMIN_TOKEN, api, demoTools, prepareBallot, submitBallot, type Election } from '../src/api'
import { renderAt } from './render'

const HOUR = 3600_000

/** Un scrutin nou, cu cheile trustees simulate, eligibilii dați și votul deschis. */
async function openElection(title: string, cnps: string[]): Promise<Election> {
  const { election } = await api.createElection({
    title,
    opensAt: new Date(Date.now() - HOUR).toISOString(),
    closesAt: new Date(Date.now() + 24 * HOUR).toISOString(),
    candidates: [
      { name: 'Ana', description: '' },
      { name: 'Bogdan', description: '' },
    ],
    trustees: [{ name: 'T1' }],
  })
  await demoTools!.simulateTrusteeKeys(election.id)
  await api.importEligible(election.id, cnps.join('\n'))
  return api.openElection(election.id)
}

/** Completează formularul „Scrutin nou” cu un titlu și doi candidați. */
async function fillNewElection(user: ReturnType<typeof renderAt>['user'], title: string) {
  await user.type(await screen.findByPlaceholderText(/Reprezentanți studenți/), title)
  const [first, second] = screen.getAllByPlaceholderText('Nume')
  await user.type(first, 'Ana')
  await user.type(second, 'Bogdan')
}

describe('panoul comisiei', () => {
  it('„Închide votul” cere confirmare: „Nu” lasă votul deschis, „Da” îl închide', async () => {
    const e = await openElection('Închidere cu confirmare', ['5040312170018'])
    const { user } = renderAt(`/comisie/${e.id}`)
    await user.click(await screen.findByRole('button', { name: 'Închide votul' }))
    expect(screen.getByText(/Închiderea e definitivă/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Nu' }))
    expect((await api.getElection(e.id)).status).toBe('open')

    await user.click(screen.getByRole('button', { name: 'Închide votul' }))
    await user.click(screen.getByRole('button', { name: 'Da, închide votul acum' }))
    expect(await screen.findByText(/Votul este închis/)).toBeTruthy()
    expect((await api.getElection(e.id)).status).toBe('closed')
  })

  it('token-urile trustees rămân după „Modifică” și după reîncărcare, până la „Am transmis”', async () => {
    const { user } = renderAt('/comisie/nou')
    await fillNewElection(user, 'Token-uri păstrate')
    await user.click(screen.getByRole('button', { name: 'Creează scrutinul' }))
    expect(await screen.findByText('Token-urile trustees: singura copie')).toBeTruthy()
    expect(document.querySelectorAll('.card-warn .cmd')).toHaveLength(3)
    const id = (await api.listElections()).find((x) => x.title === 'Token-uri păstrate')!.id

    // „Modifică”, apoi „Renunță”: înainte, token-urile se pierdeau aici
    await user.click(screen.getByRole('link', { name: 'Modifică' }))
    await user.click(await screen.findByRole('link', { name: 'Renunță' }))
    expect(await screen.findByText('Token-urile trustees: singura copie')).toBeTruthy()

    // „reîncărcarea”: aplicația pornită din nou, la aceeași adresă, fără starea navigării
    cleanup()
    const again = renderAt(`/comisie/${id}`)
    expect(await screen.findByText('Token-urile trustees: singura copie')).toBeTruthy()
    expect(document.querySelector('.card-warn code')!.textContent).toContain('--encrypt')

    await again.user.click(screen.getByRole('button', { name: /Am transmis token-urile/ }))
    expect(screen.queryByText('Token-urile trustees: singura copie')).toBeNull()
    expect(sessionStorage.getItem(`evoting.trusteeTokens.${id}`)).toBeNull()
  })

  it('„Scoate” din lista de eligibili: confirmare, apoi scoși, păstrați (au votat), absenți, invalide', async () => {
    const e = await openElection('Scoatere din listă', ['5040312170018', '6050101400015', '1960101400011'])
    const voter = generateCredential()
    await api.registerOcr(e.id, { cnp: '5040312170018', credentialPubkey: voter.publicKey })
    await api.registerOcr(e.id, { cnp: '6050101400015', credentialPubkey: generateCredential().publicKey })
    await submitBallot(api, e, voter, prepareBallot(e, voter, 0))

    const { user } = renderAt(`/comisie/${e.id}`)
    await user.click(await screen.findByRole('button', { name: 'Scoate' }))
    await user.click(screen.getByLabelText('CNP-urile de scos'))
    await user.paste(['5040312170018', '6050101400015', '2900101400014', '123'].join('\n'))
    await user.click(screen.getByRole('button', { name: 'Scoate din listă' }))
    // prima apăsare doar cere confirmarea
    expect((await api.getElection(e.id)).stats.eligible).toBe(3)
    await user.click(screen.getByRole('button', { name: 'Da, scoate-i din listă' }))
    const outcome = (await screen.findByText(/Scoși din listă: 1/)).closest('.alert')!
    expect(outcome.textContent).toContain('cu înregistrarea ștearsă: 1')
    expect(outcome.textContent).toContain('Nu erau în listă: 1')
    expect(outcome.textContent).toContain('Păstrați, pentru că au votat deja: 1')
    expect(outcome.textContent).toContain('CNP-uri invalide: 1 (linia 4)')
    expect((await api.getElection(e.id)).stats).toEqual({ eligible: 2, registered: 1, ballots: 1, voters: 1 })
  })

  it('„Cine a votat electronic”: apare doar după închidere; arată rândurile din lista de la secție și se poate descărca', async () => {
    const e = await openElection('Lista de la secție', ['5040312170018', '6050101400015', '1960101400011'])
    const voter = generateCredential()
    await api.registerOcr(e.id, { cnp: '5040312170018', credentialPubkey: voter.publicKey })
    await submitBallot(api, e, voter, prepareBallot(e, voter, 0))

    // cu votul deschis, secțiunea nu există: lista ar arăta cine a votat deja
    const first = renderAt(`/comisie/${e.id}`)
    expect(await screen.findByRole('button', { name: 'Închide votul' })).toBeTruthy()
    expect(screen.queryByText('Cine a votat electronic')).toBeNull()
    first.unmount()

    await api.closeElection(e.id)
    const { user } = renderAt(`/comisie/${e.id}`)
    await user.click(await screen.findByLabelText('Lista de la secție (CNP-uri)'))
    await user.paste(['cnp;nume', '5040312170018;Popescu Ana', '6050101400015;Ionescu Bogdan', '123;Greșit'].join('\n'))
    await user.click(screen.getByRole('button', { name: 'Verifică lista' }))
    const status = await screen.findByText(/Au votat electronic: 1 din 2 persoane verificate/)
    expect(status.closest('.alert')!.textContent).toContain('CNP-uri invalide: 1 (linia 4)')
    const rows = within(screen.getByRole('table')).getAllByRole('row')
    expect(rows.map((r) => r.textContent)).toEqual(['LiniaRândul din listă', '25040312170018;Popescu Ana'])

    const created: Blob[] = []
    const createObjectURL = vi.fn((b: Blob) => (created.push(b), 'blob:lista'))
    const revokeObjectURL = vi.fn()
    Object.assign(URL, { createObjectURL, revokeObjectURL })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await user.click(screen.getByRole('button', { name: 'Descarcă lista (CSV)' }))
    expect(click).toHaveBeenCalled()
    expect(await created[0].text()).toBe('cnp;nume\r\n5040312170018;Popescu Ana\r\n')
    click.mockRestore()
  })

  it('„Export rezultate”: după numărare, CSV și JSON cu voturile, procentele și hash-ul registrului', async () => {
    const e = await openElection('Export rezultate', ['5040312170018', '6050101400015'])
    const voter = generateCredential()
    await api.registerOcr(e.id, { cnp: '5040312170018', credentialPubkey: voter.publicKey })
    await submitBallot(api, e, voter, prepareBallot(e, voter, 1))
    await demoTools!.closeAndTally(e.id)
    const head = await api.getBoardHead(e.id)

    const created: Blob[] = []
    Object.assign(URL, { createObjectURL: vi.fn((b: Blob) => (created.push(b), 'blob:rezultat')), revokeObjectURL: vi.fn() })
    const names: string[] = []
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download)
    })
    const { user } = renderAt(`/comisie/${e.id}`)
    await user.click(await screen.findByRole('button', { name: 'Export rezultate (CSV)' }))
    await waitFor(() => expect(created).toHaveLength(1))
    const csv = await created[0].text()
    expect(csv).toContain(`registru_hash,${head.hash}`)
    expect(csv).toContain('Export rezultate,Bogdan,candidat,1,100.00')
    await user.click(screen.getByRole('button', { name: 'Export rezultate (JSON)' }))
    await waitFor(() => expect(created).toHaveLength(2))
    const json = JSON.parse(await created[1].text())
    expect(json.format).toBe('evoting-result/v1')
    expect(json.contests[0].options.map((o: { votes: number }) => o.votes)).toEqual([0, 1])
    expect(names).toEqual([`rezultat-${e.id}.csv`, `rezultat-${e.id}.json`])
    click.mockRestore()
  })

  it('modul rapid: panoul generează cheile tuturor trustees (angajamente, apoi chei), descarcă fișierul criptat, apoi decriptează automat din el', async () => {
    const { election, trusteeTokens } = await api.createElection({
      title: 'Chei automate',
      opensAt: new Date(Date.now() - HOUR).toISOString(),
      closesAt: new Date(Date.now() + 24 * HOUR).toISOString(),
      candidates: [
        { name: 'Ana', description: '' },
        { name: 'Bogdan', description: '' },
      ],
      trustees: [{ name: 'T1' }, { name: 'T2' }],
    })
    const created: Blob[] = []
    Object.assign(URL, { createObjectURL: vi.fn((b: Blob) => (created.push(b), 'blob:chei')), revokeObjectURL: vi.fn() })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const PASSWORD = 'parola-fisierului'
    const { user, unmount } = renderAt(`/comisie/${election.id}`, { trusteeTokens })
    await user.click(await screen.findByText(/Mod rapid: generează automat cheile/))
    await user.type(screen.getByLabelText('Parola fișierului de chei'), PASSWORD)
    await user.type(screen.getByLabelText('Repetă parola'), PASSWORD)
    await user.click(screen.getByRole('button', { name: 'Generează cheile și descarcă fișierul' }))
    expect(await screen.findByText(/Cheile au fost generate și trimise/, {}, { timeout: 60_000 })).toBeTruthy()
    expect(click).toHaveBeenCalled()
    click.mockRestore()
    const bundle = JSON.parse(await created[0].text())
    expect(bundle.format).toBe('evoting-trustee-key-bundle')
    expect(bundle.keys).toHaveLength(2)
    expect(JSON.stringify(bundle)).not.toContain(trusteeTokens[0].token)
    const keyed = await api.getElection(election.id)
    expect(keyed.publicKey).toBeTruthy()
    expect(keyed.trustees.every((t) => t.keyCommitment)).toBe(true)
    unmount()

    await api.importEligible(election.id, '5040312170018\n6050101400015')
    await api.openElection(election.id)
    await demoTools!.simulateVoters(election.id, 2)
    await api.closeElection(election.id)
    const second = renderAt(`/comisie/${election.id}`)
    const file = new File([JSON.stringify(bundle)], 'chei.json', { type: 'application/json' })
    const input = (await screen.findByText('Alege fișierul cu chei')).querySelector('input')!
    await second.user.upload(input, file)
    await second.user.type(await screen.findByLabelText('Parola fișierului'), PASSWORD)
    await second.user.click(screen.getByRole('button', { name: 'Verifică registrul și decriptează' }))
    await waitFor(async () => expect((await api.getElection(election.id)).status).toBe('tallied'), { timeout: 60_000 })
  })

  it('„Modifică scrutinul” salvează și bifa „doar NFC” (înainte se pierdea la salvare)', async () => {
    const { election } = await api.createElection({
      title: 'NFC schimbat la modificare',
      opensAt: new Date(Date.now() + HOUR).toISOString(),
      closesAt: new Date(Date.now() + 24 * HOUR).toISOString(),
      candidates: [
        { name: 'Ana', description: '' },
        { name: 'Bogdan', description: '' },
      ],
      trustees: [{ name: 'T1' }],
    })
    expect(election.requireNfc).toBe(false)
    const { user } = renderAt(`/comisie/${election.id}/editare`)
    const box = await screen.findByLabelText(/Doar cu cartea electronică/)
    expect((box as HTMLInputElement).checked).toBe(false)
    await user.click(box)
    await user.click(screen.getByRole('button', { name: 'Salvează modificările' }))
    expect(await screen.findByText(/doar cu cartea electronică \(NFC\), scanarea optică e refuzată/)).toBeTruthy()
    expect((await api.getElection(election.id)).requireNfc).toBe(true)

    // și înapoi: debifată, setarea se oprește
    cleanup()
    const again = renderAt(`/comisie/${election.id}/editare`)
    await again.user.click(await screen.findByLabelText(/Doar cu cartea electronică/))
    await again.user.click(screen.getByRole('button', { name: 'Salvează modificările' }))
    expect(await screen.findByText(/prin scanarea buletinului \(OCR\) sau prin NFC/)).toBeTruthy()
    expect((await api.getElection(election.id)).requireNfc).toBe(false)
  })

  it('„Modifică scrutinul” păstrează scrutinele de pe buletin, revotul și cvorumul (înainte se pierdeau la salvare)', async () => {
    const { election } = await api.createElection({
      title: 'Două scrutine de modificat',
      opensAt: new Date(Date.now() + HOUR).toISOString(),
      closesAt: new Date(Date.now() + 24 * HOUR).toISOString(),
      contests: [
        {
          title: 'Consiliu',
          candidates: [
            { name: 'Ana', description: '' },
            { name: 'Bogdan', description: '' },
          ],
        },
        {
          title: 'Senat',
          candidates: [
            { name: 'Corina', description: '' },
            { name: 'Dan', description: '' },
          ],
        },
      ],
      trustees: [{ name: 'T1' }],
    })
    expect([election.allowRevote, election.quorum]).toEqual([false, { numerator: 1, denominator: 3 }])
    const { user } = renderAt(`/comisie/${election.id}/editare`)
    const names = await screen.findAllByPlaceholderText('Nume')
    expect(names).toHaveLength(4)
    await user.clear(names[3])
    await user.type(names[3], 'Daniel')
    await user.click(screen.getByLabelText(/Ultimul vot contează/))
    await user.selectOptions(screen.getByLabelText(/Câți alegători trebuie să voteze/), 'Jumătate din eligibili + 1')
    await user.click(screen.getByRole('button', { name: 'Salvează modificările' }))
    expect(await screen.findByRole('heading', { name: 'Senat' })).toBeTruthy()
    const e = await api.getElection(election.id)
    expect(e.contests.map((c) => c.title)).toEqual(['Consiliu', 'Senat'])
    expect(e.candidates.map((c) => c.name)).toEqual(['Ana', 'Bogdan', 'Corina', 'Daniel'])
    expect([e.allowRevote, e.quorum]).toEqual([true, { numerator: 1, denominator: 2 }])
  })

  it('scrutin „doar NFC”: bifa din formular ajunge la scrutin, OCR-ul e refuzat, setarea e publică', async () => {
    const { user } = renderAt('/comisie/nou')
    await fillNewElection(user, 'Doar NFC')
    await user.click(screen.getByLabelText(/Doar cu cartea electronică/))
    // politica Active Authentication apare doar la „doar NFC”; implicit „Dacă e disponibilă”
    const policy = screen.getByLabelText(/Active Authentication/) as HTMLSelectElement
    expect(policy.value).toBe('if-available')
    await user.selectOptions(policy, 'Obligatorie')
    await user.click(screen.getByRole('button', { name: 'Creează scrutinul' }))
    expect(await screen.findByText(/doar cu cartea electronică \(NFC\), scanarea optică e refuzată; Active Authentication: obligatorie/)).toBeTruthy()
    const e = (await api.listElections()).find((x) => x.title === 'Doar NFC')!
    expect(e.requireNfc).toBe(true)
    expect(e.activeAuthentication).toBe('required')

    await demoTools!.simulateTrusteeKeys(e.id)
    await api.importEligible(e.id, '5040312170018')
    const refused = await api.registerOcr(e.id, { cnp: '5040312170018', credentialPubkey: generateCredential().publicKey }).catch((err: unknown) => err)
    expect(refused).toBeInstanceOf(ApiError)
    expect((refused as ApiError).status).toBe(403)

    cleanup()
    const pub = renderAt(`/scrutin/${e.id}`)
    await pub.user.click(await screen.findByRole('tab', { name: 'Parametri publici' }))
    expect(screen.getByText(/Doar cu cartea electronică \(NFC\)/)).toBeTruthy()
    expect(screen.getByText(/documentele fără Active Authentication \(DG15\) sunt refuzate/)).toBeTruthy()
  })
})

describe('accesul la panoul comisiei', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('token-ul se verifică o singură dată, nu la fiecare pagină a panoului (/admin/check are limită strictă)', async () => {
    const check = vi.spyOn(api, 'checkAdmin')
    const { user } = renderAt('/comisie')
    await user.click(await screen.findByRole('link', { name: 'Membri' }))
    expect(await screen.findByRole('heading', { name: 'Membrii comisiei' })).toBeTruthy()
    await user.click(within(screen.getByRole('main')).getByRole('link', { name: 'Panoul comisiei' }))
    await user.click(await screen.findByRole('link', { name: 'Scrutin nou' }))
    expect(await screen.findByRole('heading', { name: 'Scrutin nou' })).toBeTruthy()
    expect(check).toHaveBeenCalledTimes(1)
  })

  it('o eroare de rețea nu deloghează: token-ul rămâne și „Încearcă din nou” intră; doar 401 cere alt token', async () => {
    sessionStorage.setItem('evoting.adminToken', DEMO_ADMIN_TOKEN)
    const check = vi.spyOn(api, 'checkAdmin').mockRejectedValueOnce(new ApiError(0, 'Backend-ul nu răspunde'))
    const { user } = renderAt('/comisie')
    expect(await screen.findByText(/Accesul nu a putut fi verificat: Backend-ul nu răspunde/)).toBeTruthy()
    expect(sessionStorage.getItem('evoting.adminToken')).toBe(DEMO_ADMIN_TOKEN)
    await user.click(screen.getByRole('button', { name: 'Încearcă din nou' }))
    // lista scrutinelor (cu butonul „Scrutin nou”) apare doar după ce accesul a fost confirmat
    expect(await screen.findByRole('link', { name: 'Scrutin nou' })).toBeTruthy()
    expect(check).toHaveBeenCalledTimes(2)

    cleanup()
    check.mockRejectedValueOnce(new ApiError(401, 'Sesiunea comisiei lipsește sau a expirat: intră din nou cu token-ul tău'))
    renderAt('/comisie')
    expect(await screen.findByText('Sesiunea comisiei lipsește sau a expirat: intră din nou cu token-ul tău')).toBeTruthy()
    // din nou formularul de intrare, cu câmpul pentru token (la fel pe serverul real și pe cel integrat)
    expect(screen.getByLabelText('Token de acces')).toBeTruthy()
    expect(sessionStorage.getItem('evoting.adminToken')).toBeNull()
  })

  it('fără token, panoul cere token-ul: unul greșit e refuzat, al administratorului intră, un observator doar citește', async () => {
    sessionStorage.clear()
    const { user } = renderAt('/comisie')
    const field = (await screen.findByLabelText('Token de acces')) as HTMLInputElement
    // modul demonstrativ: token-ul administratorului e deja completat
    expect(field.value).toBe(DEMO_ADMIN_TOKEN)
    await user.clear(field)
    await user.type(field, 'token-gresit')
    await user.click(screen.getByRole('button', { name: 'Intră' }))
    expect(await screen.findByText('Token-ul nu e valid sau membrul a fost revocat.')).toBeTruthy()
    const again = screen.getByLabelText('Token de acces')
    await user.clear(again)
    await user.type(again, DEMO_ADMIN_TOKEN)
    await user.click(screen.getByRole('button', { name: 'Intră' }))
    expect(await screen.findByRole('link', { name: 'Scrutin nou' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Ieșire' })).toBeTruthy()

    // un observator adăugat din panou intră cu token-ul lui și nu vede butoanele care schimbă ceva
    const member = await api.createMember({ name: 'Ana Observatoare', role: 'observator' })
    cleanup()
    sessionStorage.setItem('evoting.adminToken', member.token)
    renderAt('/comisie')
    expect(await screen.findByText(/Ana Observatoare, observator/)).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Scrutin nou' })).toBeNull()
  })

  it('formularul: două scrutine pe același buletin, revotul și pragul „2 din 3” ajung în scrutinul creat', async () => {
    const { user } = renderAt('/comisie/nou')
    await fillNewElection(user, 'Consiliu și Senat')
    await user.click(screen.getByRole('button', { name: '+ Încă un scrutin pe același buletin' }))
    const titles = screen.getAllByPlaceholderText(/Titlul acestui scrutin/)
    expect(titles).toHaveLength(2)
    expect((titles[0] as HTMLInputElement).value).toBe('Consiliu și Senat')
    await user.clear(titles[0])
    await user.type(titles[0], 'Consiliul Facultății')
    await user.type(titles[1], 'Senatul')
    const names = screen.getAllByPlaceholderText('Nume')
    await user.type(names[2], 'Corina')
    await user.type(names[3], 'Dan')
    await user.click(screen.getByLabelText(/Ultimul vot contează/))
    await user.selectOptions(screen.getByLabelText('Decriptarea rezultatului cere'), 'Oricare 2 din 3')
    await user.click(screen.getByRole('button', { name: 'Creează scrutinul' }))
    expect(await screen.findByText('Token-urile trustees: singura copie')).toBeTruthy()
    const e = (await api.listElections()).find((x) => x.title === 'Consiliu și Senat')!
    expect(e.contests.map((c) => c.title)).toEqual(['Consiliul Facultății', 'Senatul'])
    expect(e.candidates.map((c) => [c.name, c.contest])).toEqual([
      ['Ana', 0],
      ['Bogdan', 0],
      ['Corina', 1],
      ['Dan', 1],
    ])
    expect([e.allowRevote, e.threshold]).toEqual([true, 2])
    // panoul arată pragul și opțiunile grupate pe scrutine
    expect(screen.getByText(/Decriptarea cere oricare 2 din 3 trustees/)).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Senatul' })).toBeTruthy()
  })

  it('pragul „t din n” revine la „toți” când se scot trustees (înainte, textul rămânea „Cu 3 din 3”)', async () => {
    const { user } = renderAt('/comisie/nou')
    await user.click(await screen.findByRole('button', { name: '+ Trustee' }))
    await user.type(screen.getByLabelText('Numele trustee-ului 4'), 'Rectoratul')
    const select = screen.getByLabelText('Decriptarea rezultatului cere') as HTMLSelectElement
    await user.selectOptions(select, 'Oricare 3 din 4')
    expect(screen.getByText(/^Cu 3 din 4/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Șterge trustee-ul 4' }))
    expect(select.value).toBe('0')
    expect(screen.queryByText(/^Cu 3 din/)).toBeNull()
    expect(screen.getByText(/^Cu toți:/)).toBeTruthy()
  })

  it('membrii: token-ul nou are „Copiază”; „Revocă” cere confirmare, „Nu” îl lasă activ, „Da” îl revocă', async () => {
    const { user } = renderAt('/comisie/membri')
    await user.type(await screen.findByPlaceholderText('ex. Maria Pop'), 'Ion Membru')
    await user.click(screen.getByRole('button', { name: 'Creează membrul' }))
    const card = (await screen.findByText(/Token-ul lui Ion Membru: afișat o singură dată/)).closest('.card') as HTMLElement
    const token = card.querySelector('code')!.textContent!
    await user.click(within(card).getByRole('button', { name: 'Copiază' }))
    expect(await within(card).findByRole('button', { name: 'Copiat' })).toBeTruthy()
    expect(await navigator.clipboard.readText()).toBe(token)

    const active = async () => !(await api.listMembers()).find((m) => m.name === 'Ion Membru')!.revokedAt
    const row = (await screen.findByRole('cell', { name: 'Ion Membru' })).closest('tr')!
    await user.click(within(row).getByRole('button', { name: 'Revocă' }))
    await user.click(within(row).getByRole('button', { name: 'Nu' }))
    expect(await active()).toBe(true)
    await user.click(within(row).getByRole('button', { name: 'Revocă' }))
    await user.click(within(row).getByRole('button', { name: 'Da, revocă definitiv' }))
    expect(await screen.findByText(/Token-ul lui Ion Membru a fost revocat/)).toBeTruthy()
    expect(await active()).toBe(false)
    expect(within(row).getByText('revocat')).toBeTruthy()
  })

  it('„Anulează scrutinul”: cere motivul și confirmarea; scrutinul apare anulat, cu motivul', async () => {
    const e = await openElection('Anulare din panou', ['5040312170018'])
    const { user } = renderAt(`/comisie/${e.id}`)
    await user.click(await screen.findByRole('button', { name: 'Anulează scrutinul' }))
    const confirm = screen.getByRole('button', { name: 'Da, anulează definitiv' }) as HTMLButtonElement
    expect(confirm.disabled).toBe(true)
    await user.type(screen.getByLabelText('Motivul anulării'), 'Lista de candidați era greșită')
    await user.click(confirm)
    expect(await screen.findByText(/Scrutinul a fost anulat\. Nu se mai votează/)).toBeTruthy()
    expect(screen.getByText(/Motivul: Lista de candidați era greșită/)).toBeTruthy()
    expect((await api.getElection(e.id)).status).toBe('cancelled')
    expect(screen.queryByRole('button', { name: 'Închide votul' })).toBeNull()
    // jurnalul arată anularea cu numele ei și motivul (înainte apărea codul brut „election.cancel”)
    await user.click(screen.getByRole('button', { name: 'Arată' }))
    expect(await screen.findByText('Scrutin anulat')).toBeTruthy()
    expect(screen.getByText(/motivul: Lista de candidați era greșită/)).toBeTruthy()
    expect(screen.queryByText('election.cancel')).toBeNull()
  })
})
