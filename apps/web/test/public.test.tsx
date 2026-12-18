// Paginile publice, pe serverul integrat: lista scrutinelor, căutarea pe board, auditul Benaloh,
// verificatorul public și procesul-verbal.

import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { encryptBallot, generateCredential } from '@evoting/crypto'
import { api, demoTools, electionParams, prepareBallot, submitBallot } from '../src/api'
import { demoElection, renderAt } from './render'

describe('pagina de start', () => {
  it('arată scrutinele de demonstrație, cu starea fiecăruia', async () => {
    renderAt('/')
    expect(await screen.findByText('Vot deschis')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Numărătoarea e publică')
    // scrutinele, pe etape, și ultimele buletine de pe registru (lanțul de hash-uri)
    expect(screen.getByRole('heading', { name: /Se votează acum/ })).toBeTruthy()
    expect(screen.getByRole('heading', { name: /Încheiate/ })).toBeTruthy()
    expect(await screen.findByRole('complementary', { name: 'Ultimele buletine de pe registrul public' })).toBeTruthy()
    expect(screen.getByText('În configurare')).toBeTruthy()
    expect(screen.getByText('Rezultat publicat')).toBeTruthy()
    // serverul integrat se vede doar ca „Mod demonstrativ”, cu explicația în „Cum funcționează”
    expect(screen.getByRole('link', { name: 'Mod demonstrativ' }).getAttribute('href')).toBe('/despre#demonstratie')
  })
})

describe('pagina scrutinului', () => {
  it('scrutinul numărat se deschide pe rezultat; tab-urile merg cu săgețile și rămân în adresă', async () => {
    const e = await demoElection('tallied')
    const { user } = renderAt(`/scrutin/${e.id}`)
    const result = await screen.findByRole('tab', { name: 'Rezultat' })
    expect(result.getAttribute('aria-selected')).toBe('true')
    expect(await screen.findByText(/buletine numărate/)).toBeTruthy()
    // modelul WAI-ARIA: un singur tab în ordinea Tab, săgeata dreapta trece la următorul
    expect(screen.getAllByRole('tab').filter((t) => t.tabIndex === 0)).toHaveLength(1)
    result.focus()
    await user.keyboard('{ArrowRight}')
    const board = screen.getByRole('tab', { name: 'Registrul public' })
    expect(board.getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(board)
    expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe(board.id)
    expect(await screen.findByPlaceholderText('Cod de urmărire (64 de caractere hex)')).toBeTruthy()
  })

  it('scrutinul deschis: rezultatul e „urna sigilată”, iar participarea are bara cu cvorumul', async () => {
    const e = await demoElection('open')
    renderAt(`/scrutin/${e.id}?tab=rezultat`)
    expect(await screen.findByText('Urna e sigilată până la închidere')).toBeTruthy()
    const meter = screen.getByRole('img', { name: /^Participare/ })
    expect(meter.getAttribute('aria-label')).toContain(`din ${e.stats.eligible} alegători`)
    expect(meter.getAttribute('aria-label')).toContain('Cvorum')
  })
})

describe('board-ul public', () => {
  it('după o căutare reușită, editarea câmpului NU produce o alarmă falsă de „conținut modificat”', async () => {
    const e = await demoElection('tallied')
    const code = (await api.getBoardPage(e.id, 1, 1)).entries[0].hash
    const { user } = renderAt(`/scrutin/${e.id}?tab=registru`)
    const input = await screen.findByPlaceholderText('Cod de urmărire (64 de caractere hex)')
    await user.type(input, code)
    await user.click(screen.getByRole('button', { name: 'Caută' }))
    const ok = await screen.findByText(/Hash-ul recalculat în browser corespunde codului/)
    expect(ok.closest('.alert')!.className).toContain('alert-ok')
    // amprenta de culoare a codului găsit, aceeași ca pe chitanța din aplicație
    expect(ok.closest('.alert')!.querySelectorAll('.fp i')).toHaveLength(4)
    // bug-ul reparat: o tastă în plus schimba mesajul verde într-o acuzație de manipulare
    await user.type(input, '{Backspace}{Backspace}')
    expect(screen.queryByText(/conținutul a fost modificat/)).toBeNull()
    expect(screen.getByText(/Hash-ul recalculat în browser corespunde codului/)).toBeTruthy()
  })

  it('la revot, codul unui buletin înlocuit spune că alegătorul a votat din nou și că se numără doar ultimul', async () => {
    const hour = 3600_000
    const { election } = await api.createElection({
      title: 'Revot pe registru',
      opensAt: new Date(Date.now() - hour).toISOString(),
      closesAt: new Date(Date.now() + 24 * hour).toISOString(),
      candidates: [
        { name: 'Ana', description: '' },
        { name: 'Bogdan', description: '' },
      ],
      trustees: [{ name: 'T1' }],
      allowRevote: true,
    })
    await demoTools!.simulateTrusteeKeys(election.id)
    await api.importEligible(election.id, '5040312170018')
    const e = await api.openElection(election.id)
    const voter = generateCredential()
    await api.registerOcr(e.id, { cnp: '5040312170018', credentialPubkey: voter.publicKey })
    const first = await submitBallot(api, e, voter, prepareBallot(e, voter, 0))
    const second = await submitBallot(api, e, voter, prepareBallot(e, voter, 1))
    const { user } = renderAt(`/scrutin/${e.id}?tab=registru`)
    const input = await screen.findByPlaceholderText('Cod de urmărire (64 de caractere hex)')
    await user.type(input, first.trackingCode)
    await user.click(screen.getByRole('button', { name: 'Caută' }))
    const notice = await screen.findByText(/a votat din nou mai târziu \(buletinul #2/)
    expect(notice.closest('.alert')!.className).toContain('alert-ok')
    // ultimul buletin: fără notă
    await user.clear(input)
    await user.type(input, second.trackingCode)
    await user.click(screen.getByRole('button', { name: 'Caută' }))
    await screen.findByText(/Buletinul #2 e în registru/)
    expect(screen.queryByText(/a votat din nou mai târziu/)).toBeNull()
  })

  it('un cod inexistent e raportat ca negăsit', async () => {
    const e = await demoElection('tallied')
    const { user } = renderAt(`/scrutin/${e.id}?tab=registru`)
    await user.type(await screen.findByPlaceholderText('Cod de urmărire (64 de caractere hex)'), 'ab'.repeat(32))
    await user.click(screen.getByRole('button', { name: 'Caută' }))
    expect(await screen.findByText('Niciun buletin cu acest cod de urmărire')).toBeTruthy()
  })
})

describe('auditul Benaloh', () => {
  /** Lipește textul în câmp (fără să-l tasteze caracter cu caracter) și apasă butonul. */
  async function check(electionId: string, text: string) {
    const { user } = renderAt(`/scrutin/${electionId}`)
    await user.click(await screen.findByRole('tab', { name: 'Audit buletin' }))
    const area = screen.getByPlaceholderText(/electionId/)
    await user.click(area)
    await user.paste(text)
    await user.click(screen.getByRole('button', { name: 'Verifică buletinul auditat' }))
    return screen.findByRole('alert')
  }

  it('date corecte → verde; opțiune declarată greșit → roșu; date incomplete sau JSON greșit → galben, fără acuzație', async () => {
    const e = await demoElection('open')
    const cred = generateCredential()
    const { ballot, secrets } = encryptBallot(electionParams(e), 1, cred.secretKey, cred.publicKey)
    const data = { electionId: e.id, ciphertexts: ballot.ciphertexts, secrets }

    const good = await check(e.id, JSON.stringify(data))
    expect(good.className).toContain('alert-ok')
    expect(good.textContent).toContain('Aplicația a criptat corect')

    cleanup()
    const lie = await check(e.id, JSON.stringify({ ...data, secrets: { ...secrets, choice: 0 } }))
    expect(lie.className).toContain('alert-bad')
    expect(lie.textContent).toContain('NU a criptat')

    for (const text of [JSON.stringify({ electionId: e.id, secrets: { choice: 0 } }), '{"ciphertexts": [']) {
      cleanup()
      const partial = await check(e.id, text)
      expect(partial.className).toContain('alert-warn')
      expect(partial.textContent).not.toContain('NU a criptat')
    }
  })

  it('cu codul afișat de aplicație: buletinul publicat se ia de pe server și se verifică; un cod necunoscut e raportat', async () => {
    const e = await demoElection('open')
    const cred = generateCredential()
    const { ballot, secrets } = encryptBallot(electionParams(e), 2, cred.secretKey, cred.publicKey)
    const published = await api.publishAuditedBallot(e.id, { ciphertexts: ballot.ciphertexts, secrets })
    const { user } = renderAt(`/scrutin/${e.id}?tab=audit`)
    const field = await screen.findByLabelText('Codul de audit afișat de aplicație')
    await user.type(field, `${published.code.slice(0, 4).toLowerCase()}-${published.code.slice(4)}`)
    await user.click(screen.getByRole('button', { name: 'Caută și verifică' }))
    const ok = await screen.findByRole('alert')
    expect(ok.className).toContain('alert-ok')
    expect(ok.textContent).toContain(`${published.code.slice(0, 4)}-${published.code.slice(4)}`)

    await user.clear(field)
    await user.type(field, 'ZZZZ-ZZZZ')
    await user.click(screen.getByRole('button', { name: 'Caută și verifică' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Nu există un buletin auditat'))
  })
})

describe('verificatorul public', () => {
  it('pe scrutinul numărat, toți pașii trec, iar marca de timp apare sărită (pe un fir: jsdom nu are Web Workers)', async () => {
    const e = await demoElection('tallied')
    const { user } = renderAt(`/scrutin/${e.id}`)
    await user.click(await screen.findByRole('tab', { name: 'Verificare publică' }))
    await user.click(screen.getByRole('button', { name: 'Verifică tot' }))
    const alert = await screen.findByText(/Toate verificările trec/)
    expect(alert.textContent).toContain('pe un fir')
    // cheile, lanțul, semnăturile, dovezile, agregatul, decriptarea și jurnalul; serverul integrat nu cere marcă de timp
    expect(document.querySelectorAll('.report-ok')).toHaveLength(7)
    expect(document.querySelectorAll('.report-skipped')).toHaveLength(1)
    // ștampila „VERIFICAT” apare doar când totul trece
    expect(document.querySelector('.stamp')?.textContent).toContain('VERIFICAT')
  })

  it('pe scrutinul deschis nu scrie „rezultatul e corect”: registrul trece, agregatul și rezultatul așteaptă numărarea', async () => {
    const e = await demoElection('open')
    const { user } = renderAt(`/scrutin/${e.id}?tab=verificare`)
    await user.click(await screen.findByRole('button', { name: 'Verifică tot' }))
    expect(await screen.findByRole('heading', { name: 'Registrul e corect, până acum' })).toBeTruthy()
    expect(screen.queryByText(/Rezultatul e corect/)).toBeNull()
    expect(screen.getByText(/Tot ce se poate verifica acum trece/).textContent).toContain('se verifică după numărare')
    // marca de timp, agregatul și decriptarea
    expect(document.querySelectorAll('.report-skipped')).toHaveLength(3)
  })

  it('un hash publicat independent greșit face verificarea să pice exact la lanț', async () => {
    const e = await demoElection('tallied')
    const { user } = renderAt(`/scrutin/${e.id}`)
    await user.click(await screen.findByRole('tab', { name: 'Verificare publică' }))
    await user.type(screen.getByPlaceholderText(/SEQ:HASH/), `1:${'0'.repeat(64)}`)
    await user.click(screen.getByRole('button', { name: 'Verifică tot' }))
    expect(await screen.findByText(/Verificarea a picat/)).toBeTruthy()
    expect(document.querySelector('.stamp')).toBeNull()
    const failed = document.querySelector('.report-fail')!
    expect(within(failed as HTMLElement).getByText(/istoria a fost rescrisă/)).toBeTruthy()
  })
})

describe('procesul-verbal', () => {
  it('conține participarea, rezultatul și hash-ul board-ului; verificarea se poate rula din pagină', async () => {
    const e = await demoElection('tallied')
    const head = await api.getBoardHead(e.id)
    const result = await api.getResult(e.id)
    const { user } = renderAt(`/scrutin/${e.id}/proces-verbal`)
    expect(await screen.findByText('Proces-verbal al scrutinului electronic')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(e.title)
    expect(screen.getByText(`${head.seq}:${head.hash}`)).toBeTruthy()
    expect(screen.getByText(String(result.totalBallots), { selector: 'th' })).toBeTruthy()
    // un document care rămâne: datele au anul (pe ecrane, data scurtă nu-l are)
    const year = String(new Date(e.opensAt).getFullYear())
    expect(screen.getByText('Intervalul de vot').nextElementSibling!.textContent).toContain(year)
    expect(screen.getByText(/Document generat la/).textContent).toContain(String(new Date().getFullYear()))
    // consultarea de demonstrație n-are cvorum: eticheta e „Cvorum”, iar valoarea o spune în cuvinte
    expect(screen.getByText('Cvorum', { selector: 'th' }).nextElementSibling!.textContent).toBe('fără cvorum')
    // marca de timp se verifică odată cu registrul; înainte, rândul spune asta
    const stamp = () => screen.getByText('Marca de timp de la închidere (RFC 3161)').nextElementSibling!.textContent
    expect(stamp()).toContain('Rulează verificarea publică')
    await user.click(screen.getByRole('button', { name: 'Rulează verificarea publică' }))
    expect(await screen.findByText(/Toate verificările trec \(7 pași trecuți din 8/)).toBeTruthy()
    expect(stamp()).toMatch(/marcă de timp/)
    // datele personale încă nu sunt șterse: rândul lipsește
    expect(screen.queryByText('Datele personale', { selector: 'th' })).toBeNull()
  })

  it('pe scrutinul deschis, verificarea din procesul-verbal spune ce se poate verifica acum, nu „toate trec”', async () => {
    const e = await demoElection('open')
    const { user } = renderAt(`/scrutin/${e.id}/proces-verbal`)
    expect(await screen.findByText('Rezultatul nu a fost publicat încă', { exact: false })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Rulează verificarea publică' }))
    const line = await screen.findByText(/Tot ce se poate verifica acum trece/)
    expect(line.textContent).toContain('5 pași trecuți din 8; 3 săriți')
  })
})
