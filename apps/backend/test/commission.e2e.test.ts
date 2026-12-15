// Comisia: membri cu roluri (comisie / observator), editarea și ștergerea scrutinelor
// în configurare, votul alb, scoaterea din lista de eligibili, lista celor care au votat electronic,
// scrutinul „doar NFC”, cvorumul și anularea.

import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import { buildTd1, bytesToBase64, prepareBallot, quorumState, submitBallot, type ApiClient, type Election } from '@evoting/api'
import { generateCredential, generateTrusteeKey, partialDecrypt, verifyElection } from '@evoting/crypto'
import { createTestChip, createTestChipWithKeys } from '../src/nfc/test-pki.js'
import { databaseAvailable, electionInput, rejects, resetDatabase, sql, startServer, type TestServer } from './helpers.js'

const available = await databaseAvailable()

describe('backend: comisia', { skip: !available }, () => {
  let s: TestServer
  before(async () => {
    await resetDatabase()
    s = await startServer()
  })
  after(async () => {
    await s?.close()
  })

  it('membrii comisiei: token propriu, rol observator doar cu citire, revocare', async () => {
    assert.deepEqual(await s.api.checkAdmin(), { id: 'root', name: 'Administrator', role: 'comisie' })
    await assert.rejects(s.anonymous.checkAdmin(), rejects(401))

    const member = await s.api.createMember({ name: 'Maria Pop', role: 'comisie' })
    const observer = await s.api.createMember({ name: 'ONG Observator', role: 'observator' })
    await assert.rejects(s.api.createMember({ name: 'x', role: 'admin' as 'comisie' }), rejects(400))
    const asMember: ApiClient = s.as(member.token)
    const asObserver: ApiClient = s.as(observer.token)
    assert.equal((await asMember.checkAdmin()).name, 'Maria Pop')
    assert.equal((await asObserver.checkAdmin()).role, 'observator')

    // observatorul citește, dar nu modifică
    const { election } = await asMember.createElection(electionInput({ title: 'Creat de membru' }))
    assert.ok((await asObserver.listElections()).some((e) => e.id === election.id))
    await asObserver.getAuditLog(election.id)
    await assert.rejects(asObserver.createElection(electionInput()), rejects(403))
    await assert.rejects(asObserver.openElection(election.id), rejects(403))
    await assert.rejects(asObserver.createMember({ name: 'y', role: 'comisie' }), rejects(403))

    // actorul din jurnal e numele membrului
    const log = await s.api.getAuditLog(election.id)
    assert.equal(log.find((x) => x.action === 'election.create')!.actor, 'comisie:Maria Pop')

    // revocarea: token-ul nu mai merge, membrul rămâne în listă
    await s.api.revokeMember(member.id)
    await assert.rejects(asMember.checkAdmin(), rejects(401))
    await assert.rejects(s.api.revokeMember(member.id), rejects(404))
    const members = await s.api.listMembers()
    assert.equal(members.length, 2)
    assert.ok(members.find((m) => m.id === member.id)!.revokedAt)
    assert.ok(!('token' in members[0]))
  })

  it('scrutinul se poate modifica și șterge doar în configurare', async () => {
    const { election } = await s.api.createElection(electionInput())
    const updated = await s.api.updateElection(election.id, {
      title: 'Titlu nou',
      candidates: [
        { name: 'Dan', description: '' },
        { name: 'Elena', description: '' },
      ],
      allowBlank: true,
    })
    assert.equal(updated.title, 'Titlu nou')
    assert.deepEqual(
      updated.candidates.map((c) => [c.name, c.kind, c.position]),
      [
        ['Dan', 'candidate', 0],
        ['Elena', 'candidate', 1],
        ['Vot alb', 'blank', 2],
      ],
    )
    // doar intervalul: candidații rămân
    const later = await s.api.updateElection(election.id, { closesAt: new Date(Date.now() + 48 * 3600_000).toISOString() })
    assert.equal(later.candidates.length, 3)
    await assert.rejects(s.api.updateElection(election.id, { closesAt: election.opensAt }), rejects(400, /după deschidere/))
    await assert.rejects(s.api.updateElection(election.id, { candidates: [{ name: 'singur', description: '' }] }), rejects(400))

    await s.api.deleteElection(election.id)
    await assert.rejects(s.api.getElection(election.id), rejects(404))
    await assert.rejects(s.api.deleteElection(election.id), rejects(404))
    // jurnalul păstrează ștergerea, fără legătură cu scrutinul dispărut
    const { trusteeTokens, election: kept } = await s.api.createElection(electionInput())
    for (const t of trusteeTokens) await s.api.submitTrusteeKey(kept.id, t.token, generateTrusteeKey(kept.id, t.trusteeId).publicKey)
    await s.api.importEligible(kept.id, '5040312170018')
    await s.api.openElection(kept.id)
    await assert.rejects(s.api.updateElection(kept.id, { title: 'x' }), rejects(409))
    await assert.rejects(s.api.deleteElection(kept.id), rejects(409))
  })

  it('votul alb e un candidat special: criptat la fel, numărat separat', async () => {
    const { election, trusteeTokens } = await s.api.createElection(electionInput({ allowBlank: true, trustees: [{ name: 'T' }] }))
    assert.equal(election.candidates.at(-1)!.kind, 'blank')
    const key = generateTrusteeKey(election.id, trusteeTokens[0].trusteeId)
    await s.api.submitTrusteeKey(election.id, trusteeTokens[0].token, key.publicKey)
    await s.api.importEligible(election.id, '5040312170018\n6050101400015')
    const opened: Election = await s.api.openElection(election.id)
    const a = generateCredential()
    const b = generateCredential()
    await s.api.registerOcr(election.id, { cnp: '5040312170018', credentialPubkey: a.publicKey })
    await s.api.registerOcr(election.id, { cnp: '6050101400015', credentialPubkey: b.publicKey })
    await submitBallot(s.api, opened, a, prepareBallot(opened, a, 3))
    await submitBallot(s.api, opened, b, prepareBallot(opened, b, 0))
    await s.api.closeElection(election.id)
    const tally = await s.api.getTally(election.id)
    await s.api.submitPartialDecryption(election.id, trusteeTokens[0].token, partialDecrypt(key.keyPair, tally.aggregate!))
    const result = await s.api.getResult(election.id)
    assert.deepEqual(
      result.counts.map((c) => c.votes),
      [1, 0, 0, 1],
    )
    assert.equal(result.counts[3].candidateId, election.candidates[3].id)
  })

  it('scoaterea din lista de eligibili: înregistrarea nevotată dispare, votul rămâne, verificatorul trece', async () => {
    const VOTED = '5040312170018'
    const REGISTERED = '6050101400015'
    const LISTED = '1800101221144'
    const ABSENT = '2900101400014'
    const { election, trusteeTokens } = await s.api.createElection(electionInput({ trustees: [{ name: 'T' }] }))
    const key = generateTrusteeKey(election.id, trusteeTokens[0].trusteeId)
    await s.api.submitTrusteeKey(election.id, trusteeTokens[0].token, key.publicKey)
    await s.api.importEligible(election.id, [VOTED, REGISTERED, LISTED].join('\n'))
    const opened = await s.api.openElection(election.id)
    const voter = generateCredential()
    const waiting = generateCredential()
    await s.api.registerOcr(election.id, { cnp: VOTED, credentialPubkey: voter.publicKey })
    await s.api.registerOcr(election.id, { cnp: REGISTERED, credentialPubkey: waiting.publicKey })
    await submitBallot(s.api, opened, voter, prepareBallot(opened, voter, 0))

    // observatorul nu poate scoate pe nimeni
    const observer = await s.api.createMember({ name: 'Observator 2', role: 'observator' })
    await assert.rejects(s.as(observer.token).removeEligible(election.id, LISTED), rejects(403))

    const result = await s.api.removeEligible(election.id, ['cnp', VOTED, REGISTERED, LISTED, ABSENT, '123', LISTED].join('\n'))
    assert.deepEqual({ ...result, invalid: result.invalid.map((x) => x.line) }, { removed: 2, registrationsRemoved: 1, notFound: 1, voted: 1, invalid: [6] })
    // CNP-ul invalid apare doar mascat, ca la import
    assert.equal(result.invalid[0].value, '…')

    const afterRemoval = await s.api.getElection(election.id)
    assert.deepEqual(afterRemoval.stats, { eligible: 1, registered: 1, ballots: 1, voters: 1 })
    assert.deepEqual(
      (await s.api.getRegistrations(election.id)).map((r) => r.credentialPubkey),
      [voter.publicKey],
    )
    // credentialul scos nu mai poate vota, iar persoana nu se mai poate înregistra
    await assert.rejects(submitBallot(s.api, opened, waiting, prepareBallot(opened, waiting, 1)), rejects(403))
    await assert.rejects(s.api.registerOcr(election.id, { cnp: REGISTERED, credentialPubkey: generateCredential().publicKey }), rejects(403))
    // poate fi adăugată la loc și se înregistrează din nou
    await s.api.importEligible(election.id, REGISTERED)
    const again = generateCredential()
    await s.api.registerOcr(election.id, { cnp: REGISTERED, credentialPubkey: again.publicKey })
    await submitBallot(s.api, opened, again, prepareBallot(opened, again, 1))

    const log = await s.api.getAuditLog(election.id)
    const entry = log.find((x) => x.action === 'eligible.remove')!
    assert.deepEqual(entry.payload, { removed: 2, registrationsRemoved: 1, notFound: 1, voted: 1, invalid: 1 })
    assert.equal(JSON.stringify(log).includes(REGISTERED), false)

    await s.api.closeElection(election.id)
    await assert.rejects(s.api.removeEligible(election.id, LISTED), rejects(409))
    const tally = await s.api.getTally(election.id)
    await s.api.submitPartialDecryption(election.id, trusteeTokens[0].token, partialDecrypt(key.keyPair, tally.aggregate!))
    const bundle = await s.api.getAuditBundle(election.id)
    const report = await verifyElection(bundle)
    assert.equal(report.ok, true, JSON.stringify(report.steps.filter((x) => x.status === 'fail')))
    assert.deepEqual(
      (await s.api.getResult(election.id)).counts.map((c) => c.votes),
      [1, 1, 0],
    )
  })

  it('cine a votat electronic: doar după închidere, doar comisia, cu liniile din lista de la secție; în jurnal doar numere', async () => {
    const VOTED = '5040312170018'
    const REGISTERED = '6050101400015'
    const LISTED = '1800101221144'
    const ABSENT = '2900101400014'
    const { election, trusteeTokens } = await s.api.createElection(electionInput({ trustees: [{ name: 'T' }] }))
    const key = generateTrusteeKey(election.id, trusteeTokens[0].trusteeId)
    await s.api.submitTrusteeKey(election.id, trusteeTokens[0].token, key.publicKey)
    await s.api.importEligible(election.id, [VOTED, REGISTERED, LISTED].join('\n'))
    const opened = await s.api.openElection(election.id)
    const voter = generateCredential()
    await s.api.registerOcr(election.id, { cnp: VOTED, credentialPubkey: voter.publicKey })
    await s.api.registerOcr(election.id, { cnp: REGISTERED, credentialPubkey: generateCredential().publicKey })
    await submitBallot(s.api, opened, voter, prepareBallot(opened, voter, 0))

    // lista de la secție: CNP-ul pe prima coloană, numele după; un CNP invalid și unul repetat
    const list = ['cnp;nume', `${VOTED};Ana`, `${REGISTERED};Bogdan`, `${LISTED};Cristi`, `${ABSENT};Dan`, '123;X', `${VOTED};Ana`].join('\n')
    // cu votul deschis, lista ar arăta cine a votat deja
    await assert.rejects(s.api.checkElectronicVoters(election.id, list), rejects(409))
    await s.api.closeElection(election.id)
    const observer = await s.api.createMember({ name: 'Observator 3', role: 'observator' })
    await assert.rejects(s.as(observer.token).checkElectronicVoters(election.id, list), rejects(403))
    await assert.rejects(s.as('token-gresit').checkElectronicVoters(election.id, list), rejects(401))

    const result = await s.api.checkElectronicVoters(election.id, list)
    assert.deepEqual({ ...result, invalid: result.invalid.map((x) => x.line) }, { checked: 4, voted: 1, votedLines: [2, 7], invalid: [6] })
    assert.equal(result.invalid[0].value, '…')
    const log = await s.api.getAuditLog(election.id)
    assert.deepEqual(log.find((x) => x.action === 'voters.electronic')?.payload, { checked: 4, voted: 1, invalid: 1 })
    assert.equal(JSON.stringify(log).includes(VOTED), false)

    // și după publicarea rezultatului
    const tally = await s.api.getTally(election.id)
    await s.api.submitPartialDecryption(election.id, trusteeTokens[0].token, partialDecrypt(key.keyPair, tally.aggregate!))
    assert.deepEqual((await s.api.checkElectronicVoters(election.id, VOTED)).votedLines, [1])
  })

  it('scrutinul „doar NFC”: OCR-ul e refuzat, cipul semnat e acceptat; setarea se poate schimba doar în configurare', async () => {
    const CNP = '6050101400015'
    const { election, trusteeTokens } = await s.api.createElection(electionInput({ trustees: [{ name: 'T' }], requireNfc: true }))
    assert.equal(election.requireNfc, true)
    // implicit, un scrutin acceptă ambele metode; setarea se poate schimba cât e în configurare
    const { election: other } = await s.api.createElection(electionInput({ title: 'Ambele metode' }))
    assert.equal(other.requireNfc, false)
    assert.equal((await s.api.updateElection(other.id, { requireNfc: true })).requireNfc, true)
    assert.equal((await s.api.updateElection(other.id, { title: 'Doar titlul' })).requireNfc, true)

    await s.api.submitTrusteeKey(election.id, trusteeTokens[0].token, generateTrusteeKey(election.id, trusteeTokens[0].trusteeId).publicKey)
    await s.api.importEligible(election.id, CNP)
    const opened = await s.api.openElection(election.id)
    await assert.rejects(s.api.updateElection(election.id, { requireNfc: false }), rejects(409))

    const v = generateCredential()
    await assert.rejects(s.api.registerOcr(election.id, { cnp: CNP, credentialPubkey: v.publicKey }), rejects(403, /doar înregistrarea cu cartea electronică/))
    const chip = await createTestChip(s.pki, buildTd1({ surname: 'Ion', givenNames: 'Ana', documentNumber: 'GL1234567', cnp: CNP, sex: 'F', expiry: '330101' }))
    const reg = await s.api.registerNfc(election.id, { ...chip, credentialPubkey: v.publicKey })
    assert.equal(reg.trustLevel, 'criptografic')
    await submitBallot(s.api, opened, v, prepareBallot(opened, v, 1))
    const created = (await s.api.getAuditLog(election.id)).find((x) => x.action === 'election.create')!
    assert.equal((created.payload as { requireNfc: boolean }).requireNfc, true)
  })

  it('cipul original: semnătura lui (Active Authentication) e verificată de server, o copie e refuzată', async () => {
    const CNP = '1990101400016'
    const { election } = await s.api.createElection(electionInput({ title: 'Anti-clonare' }))
    await s.api.importEligible(election.id, CNP)
    const mrz = buildTd1({ surname: 'Pop', givenNames: 'Ion', documentNumber: 'GL7777777', cnp: CNP, sex: 'M', expiry: '330101' })
    const chip = await createTestChipWithKeys(s.pki, mrz)
    const { dg1, sod } = chip

    // semnătura peste altă provocare decât cea trimisă: datele sunt copiate pe un cip fără cheia originală
    const replayed = { ...chip.chip, aaChallenge: bytesToBase64(new Uint8Array(8)) }
    await assert.rejects(
      s.api.registerNfc(election.id, { dg1, sod, chip: replayed, credentialPubkey: generateCredential().publicKey }),
      rejects(400, /Active Authentication/),
    )
    // cheia din DG15 trebuie să fie cea semnată de stat în SOD
    const foreign = await createTestChipWithKeys(s.pki, mrz)
    await assert.rejects(
      s.api.registerNfc(election.id, { dg1, sod, chip: { ...foreign.chip }, credentialPubkey: generateCredential().publicKey }),
      rejects(400, /hash-ul DG1[45]/),
    )

    const reg = await s.api.registerNfc(election.id, { dg1, sod, chip: chip.chip, credentialPubkey: generateCredential().publicKey })
    assert.equal(reg.chipCheck, 'active-authentication')
    // doar Chip Authentication (făcută de telefon): serverul o notează, cu DG14 verificat în SOD
    const { aaChallenge: _c, aaSignature: _s, dg15: _d, ...onlyCa } = chip.chip
    const ca = await s.api.registerNfc(election.id, { dg1, sod, chip: onlyCa, credentialPubkey: generateCredential().publicKey })
    assert.equal(ca.chipCheck, 'chip-authentication')
    // fără dovezi (profil vechi): înregistrarea merge, fără chipCheck
    const plain = await s.api.registerNfc(election.id, { dg1, sod, credentialPubkey: generateCredential().publicKey })
    assert.equal(plain.chipCheck, undefined)
    const log = (await s.api.getAuditLog(election.id)).filter((x) => x.action.startsWith('voter.')).map((x) => (x.payload as { chip?: string }).chip)
    assert.deepEqual(log, ['active-authentication', 'chip-authentication', 'neverificat'])
  })

  it('cvorumul e o setare a scrutinului; anularea oprește votul și decriptarea, iar board-ul rămâne verificabil', async () => {
    const { election: implicit } = await s.api.createElection(electionInput({ title: 'Cvorum implicit' }))
    assert.deepEqual(implicit.quorum, { numerator: 1, denominator: 3 })
    await assert.rejects(s.api.createElection(electionInput({ quorum: { numerator: 2, denominator: 2 } })), rejects(400, /subunitară/))
    const { election, trusteeTokens } = await s.api.createElection(electionInput({ trustees: [{ name: 'T' }], quorum: { numerator: 1, denominator: 2 } }))
    assert.deepEqual(election.quorum, { numerator: 1, denominator: 2 })
    assert.deepEqual((await s.api.updateElection(election.id, { quorum: { numerator: 0, denominator: 1 } })).quorum, { numerator: 0, denominator: 1 })
    assert.deepEqual((await s.api.updateElection(election.id, { title: 'Cvorum și anulare' })).quorum, { numerator: 0, denominator: 1 })
    await s.api.updateElection(election.id, { quorum: { numerator: 1, denominator: 2 } })
    // aceeași regulă și în baza de date
    await assert.rejects(sql('UPDATE elections SET quorum_numerator = 5 WHERE id = $1', [election.id]), /elections_quorum/)

    const key = generateTrusteeKey(election.id, trusteeTokens[0].trusteeId)
    await s.api.submitTrusteeKey(election.id, trusteeTokens[0].token, key.publicKey)
    await s.api.importEligible(election.id, '5040312170018\n6050101400015\n1960101400011\n6040312170011')
    await assert.rejects(s.api.cancelElection(election.id, 'Motiv destul de lung'), rejects(409, /configurare/))
    const opened = await s.api.openElection(election.id)
    const v = generateCredential()
    await s.api.registerOcr(election.id, { cnp: '5040312170018', credentialPubkey: v.publicKey })
    await submitBallot(s.api, opened, v, prepareBallot(opened, v, 2))
    const during = await s.api.getElection(election.id)
    assert.deepEqual(during.stats, { eligible: 4, registered: 1, ballots: 1, voters: 1 })
    assert.deepEqual(quorumState(during), { required: 3, voters: 1, reached: false, missing: 2 })

    // doar comisia, cu motiv
    const observer = await s.api.createMember({ name: 'Observator anulare', role: 'observator' })
    await assert.rejects(s.as(observer.token).cancelElection(election.id, 'Nu am voie să anulez'), rejects(403))
    await assert.rejects(s.api.cancelElection(election.id, 'nu'), rejects(400, /Motivul/))
    const cancelled = await s.api.cancelElection(election.id, 'Lista de candidați avea o greșeală')
    assert.equal(cancelled.status, 'cancelled')
    assert.equal(cancelled.cancellation?.reason, 'Lista de candidați avea o greșeală')
    assert.ok(cancelled.cancellation && Date.parse(cancelled.cancellation.at) > 0)

    // nimic nu mai merge: vot, înregistrare, închidere, decriptare, altă anulare
    await assert.rejects(submitBallot(s.api, opened, v, prepareBallot(opened, v, 0)), rejects(409))
    await assert.rejects(s.api.registerOcr(election.id, { cnp: '6050101400015', credentialPubkey: generateCredential().publicKey }), rejects(409))
    await assert.rejects(s.api.closeElection(election.id), rejects(409))
    await assert.rejects(s.api.cancelElection(election.id, 'A doua anulare'), rejects(409))
    // agregatul nu există (votul n-a fost închis), deci decriptarea parțială e refuzată oricum ar arăta
    const anyCiphertext = opened.candidates.map(() => ({ a: opened.publicKey!, b: opened.publicKey! }))
    await assert.rejects(s.api.submitPartialDecryption(election.id, trusteeTokens[0].token, partialDecrypt(key.keyPair, anyCiphertext)), rejects(409))
    // starea finală nu se schimbă nici direct din SQL
    await assert.rejects(sql("UPDATE elections SET status = 'closed' WHERE id = $1", [election.id]), /starea finală/)

    const entry = (await s.api.getAuditLog(election.id)).find((x) => x.action === 'election.cancel')!
    assert.deepEqual((entry.payload as { reason: string; from: string }).from, 'open')
    const b = await s.api.getAuditBundle(election.id)
    assert.equal(b.election.status, 'cancelled')
    const report = await verifyElection({ election: b.election, registrations: b.registrations, board: b.board, tally: b.tally, result: b.result })
    assert.equal(report.ok, true)
    assert.match(report.steps.find((x) => x.id === 'aggregate')!.details.join(' '), /anulat/)
  })
})
