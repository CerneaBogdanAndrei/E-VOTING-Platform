import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
import { describe, it } from 'node:test'
import { dealShares, generateCredential, generateTrusteeKey, keyCommitment, verifyElection, verifyRegistration } from '@evoting/crypto'
import {
  ApiError,
  authenticate,
  buildTd1,
  bytesToBase64,
  contestGroups,
  createMockBackend,
  dg1FromMrz,
  prepareBallot,
  quorumRequired,
  quorumState,
  recoverReceipt,
  submitBallot,
  verifyOwnBallot,
  type CreateElectionInput,
} from '../src/index.js'

const HOUR = 3600_000
const input = (over: Partial<CreateElectionInput> = {}): CreateElectionInput => ({
  title: 'Test',
  opensAt: new Date(Date.now() - HOUR).toISOString(),
  closesAt: new Date(Date.now() + 24 * HOUR).toISOString(),
  candidates: [
    { name: 'A', description: '' },
    { name: 'B', description: '' },
  ],
  trustees: [{ name: 'T1' }, { name: 'T2' }],
  ...over,
})
const status = (code: number) => (e: unknown) => e instanceof ApiError && e.status === code

describe('backend-ul simulat, cu criptografie reală', () => {
  it('scrutin complet: chei, înregistrare, vot, numărare, verificare publică', { timeout: 120_000 }, async () => {
    const { client: api, tools } = createMockBackend({ latency: false, seedVoters: { open: 2, tallied: 3 } })
    const { election, trusteeTokens } = await api.createElection(input())
    assert.equal(trusteeTokens.length, 2)
    await assert.rejects(api.openElection(election.id), /chei/)

    await tools.simulateTrusteeKeys(election.id)
    const csv = ['cnp', '5040312170018', '6050101400015', '1960101400011', '1960101400017'].join('\n')
    const imported = await api.importEligible(election.id, csv)
    assert.deepEqual([imported.imported, imported.invalid.length], [3, 1])
    const opened = await api.openElection(election.id)
    assert.equal(opened.status, 'open')
    assert.ok(opened.publicKey)

    // înregistrare OCR și NFC
    const alice = generateCredential()
    await api.registerOcr(election.id, { cnp: '5040312170018', credentialPubkey: alice.publicKey })
    await assert.rejects(api.registerOcr(election.id, { cnp: '1960101400021', credentialPubkey: generateCredential().publicKey }), status(403))
    const bob = generateCredential()
    const dg1 = dg1FromMrz(buildTd1({ surname: 'Ion', givenNames: 'Ana', documentNumber: 'GL1', cnp: '6050101400015', sex: 'F', expiry: '330101' }))
    const reg = await api.registerNfc(election.id, { dg1: bytesToBase64(dg1), sod: '', credentialPubkey: bob.publicKey })
    assert.equal(reg.trustLevel, 'criptografic')

    // vot
    const receipt = await submitBallot(api, opened, alice, prepareBallot(opened, alice, 1))
    assert.equal(receipt.seq, 1)
    await assert.rejects(submitBallot(api, opened, alice, prepareBallot(opened, alice, 0)), /a votat deja/)
    await submitBallot(api, opened, bob, prepareBallot(opened, bob, 1))
    assert.deepEqual(await verifyOwnBallot(api, election.id, receipt), { status: 'ok', seq: 1 })

    // buletin trimis cu sesiunea altui credential
    const carol = generateCredential()
    await api.registerOcr(election.id, { cnp: '1960101400011', credentialPubkey: carol.publicKey })
    const tokenAlice = await authenticate(api, election.id, alice)
    await assert.rejects(api.castBallot(election.id, prepareBallot(opened, carol, 0).ballot, tokenAlice), status(403))

    await api.closeElection(election.id)
    await tools.simulateTally(election.id)
    const result = await api.getResult(election.id)
    assert.deepEqual(
      result.counts.map((c) => c.votes),
      [0, 2],
    )

    const bundle = await api.getAuditBundle(election.id)
    const report = await verifyElection(bundle)
    assert.equal(report.ok, true, JSON.stringify(report.steps, null, 2))
    // protocolul 2: angajamentele cheilor și jurnalul cu lanț de hash-uri, verificate
    assert.equal(bundle.election.protocolVersion, 2)
    assert.equal(report.steps.find((s) => s.id === 'audit')!.status, 'ok')
    assert.ok(bundle.auditLog.some((e) => e.action === 'trustee.commit'))
  })

  it('chitanța pierdută (răspunsul la vot n-a ajuns) se recuperează de pe board, după credential', { timeout: 60_000 }, async () => {
    const { client: api, tools } = createMockBackend({ latency: false, seedVoters: { open: 1, tallied: 1 } })
    const { election } = await api.createElection(input())
    await tools.simulateTrusteeKeys(election.id)
    await api.importEligible(election.id, '5040312170018\n6050101400015')
    const opened = await api.openElection(election.id)
    const voter = generateCredential()
    const waiting = generateCredential()
    await api.registerOcr(election.id, { cnp: '5040312170018', credentialPubkey: voter.publicKey })
    await api.registerOcr(election.id, { cnp: '6050101400015', credentialPubkey: waiting.publicKey })

    // cine n-a votat nu are ce recupera
    assert.equal(await recoverReceipt(api, election.id, waiting.publicKey), null)
    await assert.rejects(api.findBallotByCredential(election.id, waiting.publicKey), status(404))

    // votul ajunge pe board, dar „telefonul” nu păstrează chitanța; a doua încercare primește 409
    const original = await submitBallot(api, opened, voter, prepareBallot(opened, voter, 1))
    await assert.rejects(submitBallot(api, opened, voter, prepareBallot(opened, voter, 1)), status(409))
    const recovered = await recoverReceipt(api, election.id, voter.publicKey.toUpperCase())
    assert.deepEqual(recovered, original)
    assert.deepEqual(await verifyOwnBallot(api, election.id, recovered!), { status: 'ok', seq: 1 })
  })

  it('scrutinele de demonstrație trec verificatorul public', { timeout: 120_000 }, async () => {
    const { client: api } = createMockBackend({ latency: false, seedVoters: { open: 3, tallied: 4 } })
    for (const id of ['consiliu-aciee-2026', 'consultare-liga-2026']) {
      const b = await api.getAuditBundle(id)
      const report = await verifyElection(b)
      assert.equal(report.ok, true, id)
    }
  })

  it('re-înregistrarea înlocuiește credentialul dacă persoana n-a votat, dar nu coboară nivelul de încredere', { timeout: 60_000 }, async () => {
    const { client: api, tools } = createMockBackend({ latency: false, seedVoters: { open: 1, tallied: 1 } })
    const { election } = await api.createElection(input())
    await tools.simulateTrusteeKeys(election.id)
    await api.importEligible(election.id, '5040312170018\n6050101400015')
    const opened = await api.openElection(election.id)

    const phone1 = generateCredential()
    const phone2 = generateCredential()
    await api.registerOcr(election.id, { cnp: '5040312170018', credentialPubkey: phone1.publicKey })
    const again = await api.registerOcr(election.id, { cnp: '5040312170018', credentialPubkey: phone2.publicKey })
    assert.equal(again.replacedPrevious, true)
    // credentialul vechi nu mai e înregistrat
    await assert.rejects(api.authChallenge(election.id, phone1.publicKey), status(403))
    await submitBallot(api, opened, phone2, prepareBallot(opened, phone2, 0))
    // după vot, nu se mai poate înlocui
    await assert.rejects(api.registerOcr(election.id, { cnp: '5040312170018', credentialPubkey: generateCredential().publicKey }), /a votat deja/)

    // NFC nu poate fi înlocuit de OCR
    const nfc = generateCredential()
    const dg1 = dg1FromMrz(buildTd1({ surname: 'Ion', givenNames: 'Ana', documentNumber: 'GL1', cnp: '6050101400015', sex: 'F', expiry: '330101' }))
    await api.registerNfc(election.id, { dg1: bytesToBase64(dg1), sod: '', credentialPubkey: nfc.publicKey })
    await assert.rejects(api.registerOcr(election.id, { cnp: '6050101400015', credentialPubkey: generateCredential().publicKey }), /nivel de încredere/)
  })

  it('votul alb e o opțiune criptată ca oricare alta și apare în rezultat', { timeout: 60_000 }, async () => {
    const { client: api, tools } = createMockBackend({ latency: false, seedVoters: { open: 1, tallied: 1 } })
    const { election } = await api.createElection(input({ allowBlank: true }))
    assert.equal(election.candidates.length, 3)
    assert.equal(election.candidates[2].kind, 'blank')
    await tools.simulateTrusteeKeys(election.id)
    await api.importEligible(election.id, '5040312170018')
    const opened = await api.openElection(election.id)
    const v = generateCredential()
    await api.registerOcr(election.id, { cnp: '5040312170018', credentialPubkey: v.publicKey })
    await submitBallot(api, opened, v, prepareBallot(opened, v, 2))
    await api.closeElection(election.id)
    await tools.simulateTally(election.id)
    const result = await api.getResult(election.id)
    assert.deepEqual(
      result.counts.map((c) => c.votes),
      [0, 0, 1],
    )
  })

  it('scrutinul se poate modifica și șterge doar în configurare', { timeout: 60_000 }, async () => {
    const { client: api, tools } = createMockBackend({ latency: false, seedVoters: { open: 1, tallied: 1 } })
    const { election } = await api.createElection(input())
    const updated = await api.updateElection(election.id, { title: 'Alt titlu', allowBlank: true })
    assert.equal(updated.title, 'Alt titlu')
    assert.equal(updated.candidates.length, 3)
    await assert.rejects(api.updateElection(election.id, { closesAt: election.opensAt }), /după deschidere/)
    await tools.simulateTrusteeKeys(election.id)
    await api.importEligible(election.id, '5040312170018')
    await api.openElection(election.id)
    await assert.rejects(api.updateElection(election.id, { title: 'x' }), status(409))
    await assert.rejects(api.deleteElection(election.id), status(409))
    // lista de eligibili se poate completa și după deschidere
    assert.equal((await api.importEligible(election.id, '6050101400015')).imported, 1)

    const { election: draft } = await api.createElection(input())
    await api.deleteElection(draft.id)
    await assert.rejects(api.getElection(draft.id), status(404))
  })

  it('scoaterea din lista de eligibili: ca pe serverul real (înregistrarea nevotată dispare, votul rămâne)', { timeout: 60_000 }, async () => {
    const { client: api, tools } = createMockBackend({ latency: false, seedVoters: { open: 1, tallied: 1 } })
    const { election } = await api.createElection(input())
    await tools.simulateTrusteeKeys(election.id)
    await api.importEligible(election.id, '5040312170018\n6050101400015\n1960101400011')
    const opened = await api.openElection(election.id)
    const voter = generateCredential()
    const waiting = generateCredential()
    await api.registerOcr(election.id, { cnp: '5040312170018', credentialPubkey: voter.publicKey })
    await api.registerOcr(election.id, { cnp: '6050101400015', credentialPubkey: waiting.publicKey })
    await submitBallot(api, opened, voter, prepareBallot(opened, voter, 0))
    const result = await api.removeEligible(election.id, '5040312170018\n6050101400015\n1960101400011\n2900101400014\n123')
    assert.deepEqual({ ...result, invalid: result.invalid.length }, { removed: 2, registrationsRemoved: 1, notFound: 1, voted: 1, invalid: 1 })
    assert.deepEqual((await api.getElection(election.id)).stats, { eligible: 1, registered: 1, ballots: 1, voters: 1 })
    await assert.rejects(submitBallot(api, opened, waiting, prepareBallot(opened, waiting, 1)), status(403))
    await api.closeElection(election.id)
    await assert.rejects(api.removeEligible(election.id, '5040312170018'), status(409))
  })

  it('cine a votat electronic: doar după închidere, cu liniile din lista de la secție', { timeout: 60_000 }, async () => {
    const { client: api, tools } = createMockBackend({ latency: false, seedVoters: { open: 1, tallied: 1 } })
    const { election } = await api.createElection(input())
    await tools.simulateTrusteeKeys(election.id)
    await api.importEligible(election.id, '5040312170018\n6050101400015\n1960101400011')
    const opened = await api.openElection(election.id)
    const voter = generateCredential()
    await api.registerOcr(election.id, { cnp: '5040312170018', credentialPubkey: voter.publicKey })
    await api.registerOcr(election.id, { cnp: '6050101400015', credentialPubkey: generateCredential().publicKey })
    await submitBallot(api, opened, voter, prepareBallot(opened, voter, 0))
    const list = ['cnp;nume', '5040312170018;Ana', '6050101400015;Bogdan', '1960101400011;Cristi', '123;X', '5040312170018;Ana'].join('\n')
    // în timpul votului, lista ar arăta cine a votat deja
    await assert.rejects(api.checkElectronicVoters(election.id, list), status(409))
    await api.closeElection(election.id)
    const result = await api.checkElectronicVoters(election.id, list)
    assert.deepEqual({ ...result, invalid: result.invalid.map((x) => x.line) }, { checked: 3, voted: 1, votedLines: [2, 6], invalid: [5] })
    const log = await api.getAuditLog(election.id)
    assert.deepEqual(log.find((x) => x.action === 'voters.electronic')?.payload, { checked: 3, voted: 1, invalid: 1 })
    assert.equal(JSON.stringify(log).includes('5040312170018'), false)

    // anulat: niciun vot electronic nu contează, deci nu există listă
    const { election: other } = await api.createElection(input())
    await tools.simulateTrusteeKeys(other.id)
    await api.importEligible(other.id, '5040312170018')
    await api.openElection(other.id)
    await api.cancelElection(other.id, 'Eroare în lista de eligibili')
    await assert.rejects(api.checkElectronicVoters(other.id, list), status(409))
  })

  it('scrutinul „doar NFC”: OCR-ul refuzat, NFC acceptat, alegătorii simulați trec prin NFC', { timeout: 60_000 }, async () => {
    const { client: api, tools } = createMockBackend({ latency: false, seedVoters: { open: 1, tallied: 1 } })
    const { election } = await api.createElection(input({ requireNfc: true }))
    assert.equal(election.requireNfc, true)
    await tools.simulateTrusteeKeys(election.id)
    await api.importEligible(election.id, '5040312170018\n6050101400015\n1960101400011')
    await api.openElection(election.id)
    await assert.rejects(api.registerOcr(election.id, { cnp: '5040312170018', credentialPubkey: generateCredential().publicKey }), status(403))
    const dg1 = dg1FromMrz(buildTd1({ surname: 'Ion', givenNames: 'Ana', documentNumber: 'GL1', cnp: '6050101400015', sex: 'F', expiry: '330101' }))
    const reg = await api.registerNfc(election.id, { dg1: bytesToBase64(dg1), sod: '', credentialPubkey: generateCredential().publicKey })
    assert.equal(reg.trustLevel, 'criptografic')
    assert.equal(await tools.simulateVoters(election.id, 2), 2)
    const regs = await api.getRegistrations(election.id)
    assert.equal(regs.length, 3)
    assert.ok(regs.every((r) => r.method === 'nfc'))
  })

  it('cvorumul e o setare a scrutinului; anularea oprește votul și numărarea, iar verificatorul o arată', { timeout: 60_000 }, async () => {
    const { client: api, tools } = createMockBackend({ latency: false, seedVoters: { open: 1, tallied: 1 } })
    // implicit o treime + 1, ca înainte
    assert.deepEqual((await api.createElection(input())).election.quorum, { numerator: 1, denominator: 3 })
    await assert.rejects(api.createElection(input({ quorum: { numerator: 3, denominator: 2 } })), status(400))
    const { election } = await api.createElection(input({ quorum: { numerator: 1, denominator: 2 } }))
    assert.deepEqual(election.quorum, { numerator: 1, denominator: 2 })
    assert.deepEqual((await api.updateElection(election.id, { quorum: { numerator: 0, denominator: 1 } })).quorum, { numerator: 0, denominator: 1 })
    await api.updateElection(election.id, { quorum: { numerator: 1, denominator: 2 } })
    assert.deepEqual(
      [
        quorumRequired({ numerator: 1, denominator: 2 }, 4),
        quorumRequired({ numerator: 1, denominator: 3 }, 3),
        quorumRequired({ numerator: 0, denominator: 1 }, 9),
      ],
      [3, 2, 0],
    )

    await tools.simulateTrusteeKeys(election.id)
    await api.importEligible(election.id, '5040312170018\n6050101400015\n1960101400011\n1960101400017')
    await assert.rejects(api.cancelElection(election.id, 'motiv suficient'), status(409))
    const opened = await api.openElection(election.id)
    const v = generateCredential()
    await api.registerOcr(election.id, { cnp: '5040312170018', credentialPubkey: v.publicKey })
    await submitBallot(api, opened, v, prepareBallot(opened, v, 0))
    const during = await api.getElection(election.id)
    // 3 eligibili (al patrulea CNP e invalid): jumătate + 1 = 2
    assert.deepEqual(quorumState(during), { required: 2, voters: 1, reached: false, missing: 1 })

    await assert.rejects(api.cancelElection(election.id, 'nu'), status(400))
    const cancelled = await api.cancelElection(election.id, 'Lista de candidați avea o greșeală')
    assert.equal(cancelled.status, 'cancelled')
    assert.equal(cancelled.cancellation?.reason, 'Lista de candidați avea o greșeală')
    await assert.rejects(api.cancelElection(election.id, 'încă o dată'), status(409))
    await assert.rejects(api.closeElection(election.id), status(409))
    const w = generateCredential()
    await assert.rejects(api.registerOcr(election.id, { cnp: '6050101400015', credentialPubkey: w.publicKey }), status(409))
    await assert.rejects(submitBallot(api, opened, v, prepareBallot(opened, v, 1)), status(409))
    assert.ok((await api.getAuditLog(election.id)).some((x) => x.action === 'election.cancel'))

    // board-ul rămâne public și verificabil; agregatul și rezultatul apar ca „sărite”, cu motivul
    const b = await api.getAuditBundle(election.id)
    const report = await verifyElection(b)
    assert.equal(report.ok, true)
    assert.match(report.steps.find((s) => s.id === 'aggregate')?.details.join(' ') ?? '', /anulat/)
  })

  it('votul e refuzat în afara intervalului, iar la closesAt serverul închide singur', { timeout: 60_000 }, async () => {
    const { client: api, tools } = createMockBackend({ latency: false, seedVoters: { open: 1, tallied: 1 } })
    const { election } = await api.createElection(input({ closesAt: new Date(Date.now() + 1200).toISOString() }))
    await tools.simulateTrusteeKeys(election.id)
    await api.importEligible(election.id, '5040312170018')
    const opened = await api.openElection(election.id)
    const v = generateCredential()
    await api.registerOcr(election.id, { cnp: '5040312170018', credentialPubkey: v.publicKey })
    await sleep(1400)
    await assert.rejects(submitBallot(api, opened, v, prepareBallot(opened, v, 0)), status(409))
    assert.equal((await api.getElection(election.id)).status, 'closed')
    const log = await api.getAuditLog(election.id)
    assert.ok(log.some((x) => x.action === 'election.close' && x.actor === 'server'))

    // un scrutin cu data închiderii trecută nu se poate deschide
    const { election: late } = await api.createElection(
      input({ opensAt: new Date(Date.now() - 2 * HOUR).toISOString(), closesAt: new Date(Date.now() - HOUR).toISOString() }),
    )
    await tools.simulateTrusteeKeys(late.id)
    await api.importEligible(late.id, '5040312170018')
    await assert.rejects(api.openElection(late.id), /a trecut/)
  })

  it('uneltele de test: alegători simulați, CNP propriu adăugat, membrii comisiei', { timeout: 120_000 }, async () => {
    const { client: api, tools } = createMockBackend({ latency: false, seedVoters: { open: 1, tallied: 1 } })
    const before = (await api.getElection('consiliu-aciee-2026')).stats.ballots
    assert.equal(await tools.simulateVoters('consiliu-aciee-2026', 2), 2)
    assert.equal((await api.getElection('consiliu-aciee-2026')).stats.ballots, before + 2)
    const page = await api.getBoardPage('consiliu-aciee-2026', 1, 2)
    assert.equal(page.entries.length, 2)
    assert.equal(page.total, before + 2)
    assert.equal(page.entries[0].seq, before + 2)

    const mine = generateCredential()
    await assert.rejects(api.registerOcr('consiliu-aciee-2026', { cnp: '2970214460012', credentialPubkey: mine.publicKey }), status(403))
    await tools.addEligibleCnp('consiliu-aciee-2026', '2970214460012')
    const reg = await api.registerOcr('consiliu-aciee-2026', { cnp: '2970214460012', credentialPubkey: mine.publicKey })
    assert.equal(reg.method, 'ocr')

    assert.equal((await api.checkAdmin()).role, 'comisie')
    const member = await api.createMember({ name: 'Observator ONG', role: 'observator' })
    assert.ok(member.token)
    assert.equal((await api.listMembers()).length, 1)
    await api.revokeMember(member.id)
    assert.ok((await api.listMembers())[0].revokedAt)
  })
})

describe('backend-ul simulat: runda 5 (scrutine pe același buletin, revot, t-din-n, autoritatea de înregistrare)', () => {
  const CNPS = '5040312170018\n6050101400015\n1960101400011\n6040312170011'

  it('două scrutine pe buletin: câte o alegere în fiecare, rezultat pe scrutine, verificatorul trece', { timeout: 120_000 }, async () => {
    const { client: api, tools } = createMockBackend({ latency: false, seedVoters: { open: 1, tallied: 1 } })
    await assert.rejects(
      api.createElection(
        input({
          contests: [
            {
              title: 'Consiliu',
              candidates: [
                { name: 'A', description: '' },
                { name: 'B', description: '' },
              ],
            },
          ],
        }),
      ),
      status(400),
    )
    const { election } = await api.createElection(
      input({
        candidates: undefined,
        allowBlank: true,
        contests: [
          {
            title: 'Consiliul Facultății',
            candidates: [
              { name: 'A', description: '' },
              { name: 'B', description: '' },
            ],
          },
          {
            title: 'Senatul',
            candidates: [
              { name: 'C', description: '' },
              { name: 'D', description: '' },
              { name: 'E', description: '' },
            ],
          },
        ],
      }),
    )
    assert.deepEqual(
      election.contests.map((c) => c.title),
      ['Consiliul Facultății', 'Senatul'],
    )
    assert.deepEqual(
      contestGroups(election).map((g) => g.candidates.map((c) => c.name)),
      [
        ['A', 'B', 'Vot alb'],
        ['C', 'D', 'E', 'Vot alb'],
      ],
    )
    await tools.simulateTrusteeKeys(election.id)
    await api.importEligible(election.id, CNPS)
    const opened = await api.openElection(election.id)
    const v = generateCredential()
    await api.registerOcr(election.id, { cnp: '5040312170018', credentialPubkey: v.publicKey })
    assert.throws(() => prepareBallot(opened, v, 1), /câte o opțiune/)
    await submitBallot(api, opened, v, prepareBallot(opened, v, [1, 4]))
    assert.equal(await tools.simulateVoters(election.id, 2), 2)
    await api.closeElection(election.id)
    await tools.simulateTally(election.id)
    const result = await api.getResult(election.id)
    const sum = (k: number) => contestGroups(opened)[k].candidates.reduce((a, c) => a + result.counts.find((x) => x.candidateId === c.id)!.votes, 0)
    assert.deepEqual([sum(0), sum(1), result.totalBallots], [3, 3, 3])
    const b = await api.getAuditBundle(election.id)
    const report = await verifyElection(b)
    assert.equal(report.ok, true, JSON.stringify(report.steps.filter((x) => x.status !== 'ok')))
  })

  it('revotul: doar cu setarea; se numără ultimul vot, iar chitanța veche arată că a fost înlocuită', { timeout: 120_000 }, async () => {
    const { client: api, tools } = createMockBackend({ latency: false, seedVoters: { open: 1, tallied: 1 } })
    const { election } = await api.createElection(input({ allowRevote: true }))
    assert.equal(election.allowRevote, true)
    await tools.simulateTrusteeKeys(election.id)
    await api.importEligible(election.id, CNPS)
    const opened = await api.openElection(election.id)
    const v = generateCredential()
    await api.registerOcr(election.id, { cnp: '5040312170018', credentialPubkey: v.publicKey })
    const first = await submitBallot(api, opened, v, prepareBallot(opened, v, 0))
    const second = await submitBallot(api, opened, v, prepareBallot(opened, v, 1))
    assert.deepEqual(await verifyOwnBallot(api, election.id, first), { status: 'ok', seq: 1, supersededBy: 2 })
    assert.deepEqual(await verifyOwnBallot(api, election.id, second), { status: 'ok', seq: 2 })
    assert.equal((await recoverReceipt(api, election.id, v.publicKey))?.seq, 2)
    assert.deepEqual([(await api.getElection(election.id)).stats.ballots, (await api.getElection(election.id)).stats.voters], [2, 1])
    await api.closeElection(election.id)
    await tools.simulateTally(election.id)
    const result = await api.getResult(election.id)
    assert.deepEqual([result.counts.map((c) => c.votes), result.totalBallots], [[0, 1], 1])
    const b = await api.getAuditBundle(election.id)
    assert.equal((await verifyElection(b)).ok, true)

    // fără setare, al doilea vot e refuzat
    const { election: once } = await api.createElection(input())
    await tools.simulateTrusteeKeys(once.id)
    await api.importEligible(once.id, CNPS)
    const o = await api.openElection(once.id)
    const w = generateCredential()
    await api.registerOcr(once.id, { cnp: '6050101400015', credentialPubkey: w.publicKey })
    await submitBallot(api, o, w, prepareBallot(o, w, 0))
    await assert.rejects(submitBallot(api, o, w, prepareBallot(o, w, 1)), /a votat deja/)
  })

  it('t-din-n: cheia se generează distribuit, rezultatul iese cu doar t trustees, verificatorul trece', { timeout: 120_000 }, async () => {
    const { client: api, tools } = createMockBackend({ latency: false, seedVoters: { open: 1, tallied: 1 } })
    // cu doi trustees, pragul 2 înseamnă „toți” (n-din-n), iar 1 nu e permis
    assert.equal((await api.createElection(input({ threshold: 2 }))).election.threshold, null)
    await assert.rejects(api.createElection(input({ threshold: 1 })), /cel puțin trei trustees/)
    await assert.rejects(api.createElection(input({ trustees: [{ name: 'A' }, { name: 'B' }, { name: 'C' }], threshold: 1 })), status(400))
    const { election, trusteeTokens } = await api.createElection(input({ trustees: [{ name: 'A' }, { name: 'B' }, { name: 'C' }], threshold: 2 }))
    assert.equal(election.threshold, 2)
    // trustee-ul 1 cu „CLI-ul” (cheia la el), ceilalți în simulator
    const k1 = generateTrusteeKey(election.id, trusteeTokens[0].trusteeId)
    // protocolul 2: întâi angajamentul; cheia abia după ce și-au publicat toți angajamentul
    await api.commitTrusteeKey(election.id, trusteeTokens[0].token, { trusteeId: k1.keyPair.trusteeId, commitment: keyCommitment(election.id, k1.publicKey) })
    await assert.rejects(api.submitTrusteeKey(election.id, trusteeTokens[0].token, k1.publicKey), /angajamentul/)
    await assert.rejects(
      api.submitTrusteeDealing(election.id, trusteeTokens[0].token, { trusteeId: k1.keyPair.trusteeId, commitments: [], shares: [] }),
      /după ce toți/,
    )
    // ceilalți doi, în simulator (angajamente și chei), apoi cheia trustee-ului 1, apoi părțile celorlalți
    await tools.simulateTrusteeKeys(election.id)
    await api.submitTrusteeKey(election.id, trusteeTokens[0].token, k1.publicKey)
    let e = await tools.simulateTrusteeKeys(election.id)
    const participants = e.trustees.map((t, k) => ({ trusteeId: t.id, index: k + 1, publicKeyShare: t.publicKeyShare! }))
    // o parte stricată pentru trustee-ul 2: contestația lui o anulează, apoi trustee-ul 1 retrimite corect
    const bad = dealShares(election.id, k1.keyPair, 2, participants)
    bad.shares[1].value = bad.shares[2].value
    await api.submitTrusteeDealing(election.id, trusteeTokens[0].token, bad)
    await assert.rejects(api.openElection(election.id), /distribuită/)
    e = await tools.simulateTrusteeKeys(election.id)
    assert.equal(e.trustees[0].dkg, null, 'partea greșită a fost anulată după contestație')
    assert.ok((await api.getAuditLog(election.id)).some((x) => x.action === 'trustee.complaint'))
    await api.submitTrusteeDealing(election.id, trusteeTokens[0].token, dealShares(election.id, k1.keyPair, 2, participants))
    e = await tools.simulateTrusteeKeys(election.id)
    await api.confirmTrusteeShares(election.id, trusteeTokens[0].token, { ok: true })
    e = await api.getElection(election.id)
    assert.ok(e.trustees.every((t) => t.dkgConfirmed && t.verificationKey))
    await api.importEligible(election.id, CNPS)
    await api.openElection(election.id)
    assert.equal(await tools.simulateVoters(election.id, 3), 3)
    await api.closeElection(election.id)
    // trustee-ul 1 nu decriptează: ajung ceilalți doi
    const tallied = await tools.simulateTally(election.id)
    assert.equal(tallied.status, 'tallied')
    assert.deepEqual(
      tallied.trustees.map((t) => t.partialDecryptionSubmitted),
      [false, true, true],
    )
    const b = await api.getAuditBundle(election.id)
    const report = await verifyElection(b)
    assert.equal(report.ok, true, JSON.stringify(report.steps.filter((x) => x.status !== 'ok')))
    assert.match(report.steps.find((x) => x.id === 'decryption')!.details.join(' '), /pragul: 2 din 3/)
  })

  it('autoritatea de înregistrare semnează fiecare credential, iar verificatorul o cere', { timeout: 60_000 }, async () => {
    const { client: api, tools } = createMockBackend({ latency: false, seedVoters: { open: 1, tallied: 1 } })
    const { election } = await api.createElection(input())
    assert.ok(election.registrarPublicKey)
    await tools.simulateTrusteeKeys(election.id)
    await api.importEligible(election.id, CNPS)
    await api.openElection(election.id)
    await tools.simulateVoters(election.id, 2)
    const regs = await api.getRegistrations(election.id)
    assert.ok(regs.every((r) => verifyRegistration(election.registrarPublicKey!, election.id, r.credentialPubkey, r.registrarSignature)))
    const b = await api.getAuditBundle(election.id)
    assert.equal((await verifyElection(b)).ok, true)
    b.registrations[0].registrarSignature = null
    assert.equal((await verifyElection(b)).steps.find((s) => s.id === 'credentials')!.status, 'fail')
  })

  it('serverul integrat își păstrează datele între porniri (voturi, înregistrări, cheia HMAC)', { timeout: 120_000 }, async () => {
    let saved: string | null = null
    const storage = { load: () => saved, save: (json: string) => void (saved = json) }
    const first = createMockBackend({ latency: false, seedVoters: { open: 1, tallied: 1 }, storage })
    const opened = await first.client.getElection('consiliu-aciee-2026')
    const me = generateCredential()
    const cnp = (await first.tools.sampleCnp(opened.id))!
    await first.client.registerOcr(opened.id, { cnp, credentialPubkey: me.publicKey })
    const receipt = await submitBallot(first.client, opened, me, prepareBallot(opened, me, 0))
    // salvarea se face după răspuns, pe rând
    await sleep(50)
    assert.ok(saved)

    // „aplicația repornește”: același vot pe board, aceeași persoană nu se mai poate înregistra din nou
    const second = createMockBackend({ latency: false, seedVoters: { open: 1, tallied: 1 }, storage })
    assert.deepEqual(await verifyOwnBallot(second.client, opened.id, receipt), { status: 'ok', seq: receipt.seq })
    await assert.rejects(second.client.registerOcr(opened.id, { cnp, credentialPubkey: generateCredential().publicKey }), /a votat deja/)
    const b = await second.client.getAuditBundle(opened.id)
    assert.equal((await verifyElection(b)).ok, true)

    // o stare stricată sau din altă versiune nu blochează pornirea: datele se generează din nou
    saved = '{"version": 0}'
    const third = createMockBackend({ latency: false, seedVoters: { open: 1, tallied: 1 }, storage })
    assert.equal((await third.client.getElection(opened.id)).stats.ballots, 1)
  })

  it('înscrierea deschisă: pe serverul integrat orice CNP valid se poate înregistra', { timeout: 60_000 }, async () => {
    const strict = createMockBackend({ latency: false, seedVoters: { open: 1, tallied: 1 } })
    const open = createMockBackend({ latency: false, seedVoters: { open: 1, tallied: 1 }, openEnrollment: true })
    const pubkey = () => generateCredential().publicKey
    await assert.rejects(strict.client.registerOcr('consiliu-aciee-2026', { cnp: '5040312170018', credentialPubkey: pubkey() }), status(403))
    const reg = await open.client.registerOcr('consiliu-aciee-2026', { cnp: '5040312170018', credentialPubkey: pubkey() })
    assert.equal(reg.trustLevel, 'optic')
    // un CNP invalid tot se refuză, iar după încheierea votului nu se mai înscrie nimeni
    await assert.rejects(open.client.registerOcr('consiliu-aciee-2026', { cnp: '5040312170019', credentialPubkey: pubkey() }), status(400))
    await assert.rejects(open.client.registerOcr('consultare-liga-2026', { cnp: '6050101400015', credentialPubkey: pubkey() }), status(409))
    const log = await open.client.getAuditLog('consiliu-aciee-2026')
    assert.ok(log.some((l) => l.action === 'eligible.enroll'))
  })

  it('demonstrația: votul se încheie și se numără la cerere, cu votul alegătorului inclus', { timeout: 60_000 }, async () => {
    const { client: api, tools } = createMockBackend({ latency: false, seedVoters: { open: 2, tallied: 1 }, openEnrollment: true })
    const e = await api.getElection('consiliu-aciee-2026')
    const me = generateCredential()
    await api.registerOcr(e.id, { cnp: '5040312170018', credentialPubkey: me.publicKey })
    await submitBallot(api, e, me, prepareBallot(e, me, 0))
    const tallied = await tools.closeAndTally(e.id)
    assert.equal(tallied.status, 'tallied')
    const result = await api.getResult(e.id)
    assert.equal(result.totalBallots, 3)
    await assert.rejects(tools.closeAndTally('senat-udjg-2026'), status(409))
  })
})
