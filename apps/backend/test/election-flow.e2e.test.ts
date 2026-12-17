// Un scrutin complet pe PostgreSQL real, de la crearea de către comisie până la
// verificarea publică, cu toate încercările de fraudă pe care serverul trebuie să le respingă.

import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { after, before, describe, it } from 'node:test'
import {
  ApiError,
  authenticate,
  buildTd1,
  bytesToBase64,
  base64ToBytes,
  prepareBallot,
  recoverReceipt,
  submitBallot,
  verifyOwnBallot,
  buildResultExport,
  resultExportCsv,
  VERSION,
  type Election,
} from '@evoting/api'
import {
  ballotDigest,
  ballotSignatureMessage,
  generateCredential,
  generateTrusteeKey,
  keyCommitment,
  partialDecrypt,
  pointFromHex,
  pointToHex,
  G,
  signMessage,
  verifyElection,
  type TrusteeKeyPair,
} from '@evoting/crypto'
import { createTestChip, createTestPki, issueTestCrl, issueTestDsc } from '../src/nfc/test-pki.js'
import { databaseAvailable, electionInput, rejects, resetDatabase, sql, startServer, type TestServer } from './helpers.js'

const available = await databaseAvailable()
if (!available) console.log('# PostgreSQL de test indisponibil (TEST_DATABASE_URL): testele end-to-end sunt sărite')

const CNPS = ['5040312170018', '6050101400015', '1960101400011', '1960101400021', '2970214460012']

describe('backend: scrutin complet pe PostgreSQL', { skip: !available }, () => {
  let s: TestServer
  let election: Election
  let trusteeTokens: { trusteeId: string; token: string }[]
  const keys: TrusteeKeyPair[] = []
  const voters = CNPS.map(() => generateCredential())
  let raceChoice = 0

  before(async () => {
    await resetDatabase()
    s = await startServer()
  })
  after(async () => {
    await s?.close()
  })

  it('comisia creează scrutinul; fără token de comisie, cererea e refuzată', async () => {
    const input = electionInput()
    await assert.rejects(s.anonymous.createElection(input), rejects(401))
    await assert.rejects(s.api.createElection({ ...input, candidates: input.candidates!.slice(0, 1) }), rejects(400))
    const created = await s.api.createElection(input)
    election = created.election
    trusteeTokens = created.trusteeTokens
    assert.equal(election.status, 'draft')
    assert.equal(trusteeTokens.length, 2)
    assert.ok(election.candidates.every((c) => c.kind === 'candidate'))
    const stored = await sql<{ token_hash: string }>('SELECT token_hash FROM trustees')
    assert.ok(
      stored.rows.every((r) => !trusteeTokens.some((t) => t.token === r.token_hash)),
      'token-urile nu se păstrează în clar',
    )
  })

  it('trustees publică întâi angajamentele, apoi Yᵢ cu dovadă Schnorr; token greșit, dovadă invalidă sau cheie neangajată sunt refuzate', async () => {
    const [t1, t2] = trusteeTokens
    const k1 = generateTrusteeKey(election.id, t1.trusteeId)
    const k2 = generateTrusteeKey(election.id, t2.trusteeId)
    assert.equal(election.protocolVersion, 2)
    const c1 = { trusteeId: t1.trusteeId, commitment: keyCommitment(election.id, k1.publicKey) }
    const c2 = { trusteeId: t2.trusteeId, commitment: keyCommitment(election.id, k2.publicKey) }
    await assert.rejects(s.api.commitTrusteeKey(election.id, 'token-gresit', c1), rejects(401))
    await assert.rejects(s.api.commitTrusteeKey(election.id, t2.token, c1), rejects(403))
    await assert.rejects(s.api.commitTrusteeKey(election.id, t1.token, { ...c1, commitment: 'nu-e-hash' }), rejects(400, /SHA-256/))
    await s.api.commitTrusteeKey(election.id, t1.token, c1)
    await assert.rejects(s.api.commitTrusteeKey(election.id, t1.token, c1), rejects(409, /deja/))
    // cheia nu se poate trimite cât timp un alt trustee nu și-a publicat angajamentul (A4)
    await assert.rejects(s.api.submitTrusteeKey(election.id, t1.token, k1.publicKey), rejects(409, /angajamentul/))
    await s.api.commitTrusteeKey(election.id, t2.token, c2)
    await assert.rejects(s.api.submitTrusteeKey(election.id, 'token-gresit', k1.publicKey), rejects(401))
    await assert.rejects(s.api.submitTrusteeKey(election.id, t2.token, k1.publicKey), rejects(403))
    await assert.rejects(s.api.submitTrusteeKey(election.id, t1.token, { ...k1.publicKey, proof: k2.publicKey.proof }), rejects(400, /Schnorr/))
    // o altă cheie, validă, dar alta decât cea angajată, e refuzată
    const other = generateTrusteeKey(election.id, t1.trusteeId)
    await assert.rejects(s.api.submitTrusteeKey(election.id, t1.token, other.publicKey), rejects(400, /angajamentului/))
    await s.api.submitTrusteeKey(election.id, t1.token, k1.publicKey)
    await assert.rejects(s.api.submitTrusteeKey(election.id, t1.token, k1.publicKey), rejects(409))
    await assert.rejects(s.api.openElection(election.id), rejects(409, /Lipse(ște cheia|sc cheile)/))
    election = await s.api.submitTrusteeKey(election.id, t2.token, k2.publicKey)
    keys.push(k1.keyPair, k2.keyPair)
    assert.ok(election.publicKey)
    assert.equal(pointToHex(pointFromHex(k1.publicKey.publicKeyShare).add(pointFromHex(k2.publicKey.publicKeyShare))), election.publicKey)
  })

  it('importul de eligibili păstrează doar HMAC(CNP) și merge și după deschidere', async () => {
    const csv = ['cnp', ...CNPS.slice(0, 4), CNPS[0], '1234567890123', ''].join('\n')
    const r = await s.api.importEligible(election.id, csv)
    assert.deepEqual([r.imported, r.duplicates, r.invalid.length], [4, 1, 1])
    const rows = await sql<{ cnp_hmac: string }>('SELECT cnp_hmac FROM eligible_voters')
    assert.equal(rows.rowCount, 4)
    assert.ok(rows.rows.every((x) => /^[0-9a-f]{64}$/.test(x.cnp_hmac) && !CNPS.includes(x.cnp_hmac)))
    election = await s.api.openElection(election.id)
    assert.equal(election.status, 'open')
    // un student înmatriculat târziu se poate adăuga și în timpul votului
    assert.equal((await s.api.importEligible(election.id, CNPS[4])).imported, 1)
  })

  it('înregistrarea optică: eligibilitate, re-înregistrare înainte de vot, un credential per persoană', async () => {
    const reg = await s.api.registerOcr(election.id, { cnp: CNPS[0], credentialPubkey: voters[0].publicKey })
    assert.equal(reg.trustLevel, 'optic')
    assert.equal(reg.replacedPrevious, undefined)
    // alt telefon, înainte de vot: credentialul vechi e înlocuit
    const other = generateCredential()
    const again = await s.api.registerOcr(election.id, { cnp: CNPS[0], credentialPubkey: other.publicKey })
    assert.equal(again.replacedPrevious, true)
    await assert.rejects(s.api.authChallenge(election.id, voters[0].publicKey), rejects(403))
    // și înapoi pe telefonul inițial, ca restul testului să-l folosească
    assert.equal((await s.api.registerOcr(election.id, { cnp: CNPS[0], credentialPubkey: voters[0].publicKey })).replacedPrevious, true)
    await assert.rejects(s.api.registerOcr(election.id, { cnp: '5000101400012', credentialPubkey: generateCredential().publicKey }), rejects(403))
    await assert.rejects(s.api.registerOcr(election.id, { cnp: CNPS[1], credentialPubkey: voters[0].publicKey }), rejects(409, /Credentialul/))
    await assert.rejects(s.api.registerOcr(election.id, { cnp: CNPS[1], credentialPubkey: 'zz' }), rejects(400))
    await s.api.registerOcr(election.id, { cnp: CNPS[2], credentialPubkey: voters[2].publicKey })
    await s.api.registerOcr(election.id, { cnp: CNPS[3], credentialPubkey: voters[3].publicKey })
  })

  it('înregistrarea NFC: Passive Authentication acceptă cipul semnat și respinge DG1 modificat sau CSCA străin', async () => {
    const mrz = buildTd1({ surname: 'Ionescu', givenNames: 'Maria', documentNumber: 'GL7654321', cnp: CNPS[1], sex: 'F', expiry: '330101' })
    const chip = await createTestChip(s.pki, mrz)

    // DG1 modificat (alt CNP), cu același SOD
    const other = buildTd1({ surname: 'Ionescu', givenNames: 'Maria', documentNumber: 'GL7654321', cnp: CNPS[4], sex: 'F', expiry: '330101' })
    const forgedDg1 = (await createTestChip(s.pki, other)).dg1
    await assert.rejects(s.api.registerNfc(election.id, { dg1: forgedDg1, sod: chip.sod, credentialPubkey: voters[1].publicKey }), rejects(400, /hash-ul DG1/))

    // cip semnat de un CSCA în care serverul nu are încredere
    const rogue = await createTestChip(await createTestPki(), mrz)
    await assert.rejects(s.api.registerNfc(election.id, { ...rogue, credentialPubkey: voters[1].publicKey }), rejects(400, /CSCA/))

    // cip semnat de un Document Signer revocat în CRL-ul CSCA-ului: refuzat explicit, cu codul PA_DSC_REVOKED
    const revokedPki = await issueTestDsc(s.pki, 77)
    await writeFile(join(s.config.crlDirs[0], 'test-csca.crl'), await issueTestCrl(s.pki, { revoked: [77] }))
    await s.reloadCrls()
    const revoked = await createTestChip(revokedPki, mrz)
    await assert.rejects(s.api.registerNfc(election.id, { ...revoked, credentialPubkey: voters[1].publicKey }), (err) => {
      rejects(400, /Document Signer \(seria 4D\) a fost revocat/)(err)
      assert.equal((err as ApiError).code, 'PA_DSC_REVOKED')
      return true
    })

    // SOD cu semnătura alterată
    const sod = base64ToBytes(chip.sod)
    sod[sod.length - 5] ^= 0xff
    await assert.rejects(s.api.registerNfc(election.id, { dg1: chip.dg1, sod: bytesToBase64(sod), credentialPubkey: voters[1].publicKey }), rejects(400))

    const reg = await s.api.registerNfc(election.id, { ...chip, credentialPubkey: voters[1].publicKey })
    assert.equal(reg.method, 'nfc')
    assert.equal(reg.trustLevel, 'criptografic')
    // o înregistrare NFC nu poate fi înlocuită de una OCR (nivel de încredere mai mic)
    await assert.rejects(s.api.registerOcr(election.id, { cnp: CNPS[1], credentialPubkey: generateCredential().publicKey }), rejects(409, /nivel de încredere/))
  })

  it('votul: autentificare cu provocare semnată, buletin verificat, cod de urmărire', async () => {
    election = await s.api.getElection(election.id)
    const receipt = await submitBallot(s.api, election, voters[0], prepareBallot(election, voters[0], 1))
    assert.equal(receipt.seq, 1)
    assert.deepEqual(await verifyOwnBallot(s.api, election.id, receipt), { status: 'ok', seq: 1 })
    // chitanța pierdută pe drum se recuperează de pe board, după credential; cine n-a votat n-are ce recupera
    assert.equal((await s.anonymous.findBallotByCredential(election.id, voters[0].publicKey)).hash, receipt.trackingCode)
    assert.deepEqual(await recoverReceipt(s.anonymous, election.id, voters[0].publicKey), receipt)
    assert.equal(await recoverReceipt(s.anonymous, election.id, voters[1].publicKey), null)
    await assert.rejects(s.anonymous.findBallotByCredential(election.id, voters[1].publicKey), rejects(404))
    await assert.rejects(submitBallot(s.api, election, voters[0], prepareBallot(election, voters[0], 2)), rejects(409, /a votat deja/))
    // după vot, credentialul nu mai poate fi înlocuit
    await assert.rejects(s.api.registerOcr(election.id, { cnp: CNPS[0], credentialPubkey: generateCredential().publicKey }), rejects(409, /a votat deja/))
  })

  it('autentificarea respinge semnături greșite, provocări refolosite și credentiale neînregistrate', async () => {
    const intruder = generateCredential()
    await assert.rejects(s.api.authChallenge(election.id, intruder.publicKey), rejects(403))
    const ch = await s.api.authChallenge(election.id, voters[2].publicKey)
    assert.equal((await sql('SELECT 1 FROM auth_challenges WHERE id = $1', [ch.challengeId])).rowCount, 1)
    await assert.rejects(s.api.authVerify(ch.challengeId, signMessage(intruder.secretKey, 'altceva')), rejects(401))
    // provocarea s-a consumat
    await assert.rejects(s.api.authVerify(ch.challengeId, signMessage(voters[2].secretKey, 'altceva')), rejects(401))
    assert.equal((await sql('SELECT 1 FROM auth_challenges WHERE id = $1', [ch.challengeId])).rowCount, 0)
    await assert.rejects(s.api.castBallot(election.id, prepareBallot(election, voters[2], 0).ballot, 'sesiune-falsa'), rejects(401))
    const token = await authenticate(s.api, election.id, voters[3])
    await assert.rejects(s.api.castBallot(election.id, prepareBallot(election, voters[2], 0).ballot, token), rejects(403))
  })

  it('buletine invalide sunt respinse: semnătură greșită, dovezi pentru alt scrutin, criptotext înlocuit', async () => {
    const token = await authenticate(s.api, election.id, voters[2])
    const { ballot } = prepareBallot(election, voters[2], 0)
    const tampered = structuredClone(ballot)
    tampered.ciphertexts[0] = structuredClone(ballot.ciphertexts[1])
    await assert.rejects(s.api.castBallot(election.id, tampered, token), rejects(400, /Semnătura/))
    // re-semnat de alegător, dar dovezile nu mai corespund criptotextelor
    tampered.signature = signMessage(voters[2].secretKey, ballotSignatureMessage(ballotDigest(tampered)))
    await assert.rejects(s.api.castBallot(election.id, tampered, token), rejects(400, /Dovada/))
    // buletin construit pentru alt scrutin (alt ID în contextul Fiat-Shamir)
    const foreign = prepareBallot({ ...election, id: 'alt-scrutin' }, voters[2], 0).ballot
    await assert.rejects(s.api.castBallot(election.id, { ...foreign, electionId: election.id }, token), rejects(400))
  })

  it('două voturi trimise simultan cu același credential: doar unul intră pe board', async () => {
    const [t1, t2] = await Promise.all([authenticate(s.api, election.id, voters[2]), authenticate(s.api, election.id, voters[2])])
    const results = await Promise.allSettled([
      s.api.castBallot(election.id, prepareBallot(election, voters[2], 0).ballot, t1),
      s.api.castBallot(election.id, prepareBallot(election, voters[2], 2).ballot, t2),
    ])
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1)
    // care dintre cele două câștigă cursa e întâmplător; rezultatul final ține cont de el
    raceChoice = results[0].status === 'fulfilled' ? 0 : 2
    const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult
    assert.equal((rejected.reason as ApiError).status, 409)
  })

  it('board-ul e append-only chiar și pentru cine are acces la baza de date (fără a dezactiva trigger-ul)', async () => {
    await assert.rejects(sql("UPDATE ballots SET signature = 'x' WHERE seq = 1"), /append-only/)
    await assert.rejects(sql('DELETE FROM ballots WHERE seq = 1'), /append-only/)
    // TRUNCATE ocolește trigger-ele pe rând; are trigger-ul lui (005_append_only.sql)
    await assert.rejects(sql('TRUNCATE ballots'), /append-only/)
  })

  it('board-ul se poate citi pe pagini, cele mai noi intrări primele', async () => {
    const page = await s.anonymous.getBoardPage(election.id, 1, 1)
    assert.equal(page.total, 2)
    assert.equal(page.entries.length, 1)
    assert.equal(page.entries[0].seq, 2)
    assert.equal((await s.anonymous.getBoardPage(election.id, 2, 1)).entries[0].seq, 1)
    assert.equal((await s.anonymous.getBoardPage(election.id, 3, 1)).entries.length, 0)
  })

  it('la închidere se publică agregatul; trustees decriptează; rezultatul se publică', async () => {
    await submitBallot(s.api, election, voters[1], prepareBallot(election, voters[1], 1))
    await submitBallot(s.api, election, voters[3], prepareBallot(election, voters[3], 2))
    await assert.rejects(s.api.submitPartialDecryption(election.id, trusteeTokens[0].token, partialDecrypt(keys[0], [])), rejects(409))
    election = await s.api.closeElection(election.id)
    assert.equal(election.status, 'closed')
    await assert.rejects(s.api.registerOcr(election.id, { cnp: CNPS[4], credentialPubkey: voters[4].publicKey }), rejects(409))
    const tally = await s.api.getTally(election.id)
    assert.equal(tally.aggregate!.length, 3)

    // trustee care trișează: o decriptare parțială modificată e respinsă
    const cheat = partialDecrypt(keys[0], tally.aggregate!)
    cheat.shares[0] = pointToHex(pointFromHex(cheat.shares[0]).add(G))
    await assert.rejects(s.api.submitPartialDecryption(election.id, trusteeTokens[0].token, cheat), rejects(400, /Dovada/))

    await s.api.submitPartialDecryption(election.id, trusteeTokens[0].token, partialDecrypt(keys[0], tally.aggregate!))
    await assert.rejects(s.api.getResult(election.id), rejects(404))
    election = await s.api.submitPartialDecryption(election.id, trusteeTokens[1].token, partialDecrypt(keys[1], tally.aggregate!))
    assert.equal(election.status, 'tallied')
    const result = await s.api.getResult(election.id)
    const expected = [0, 2, 1]
    expected[raceChoice]++
    assert.deepEqual(
      result.counts.map((c) => c.votes),
      expected,
    )
    assert.equal(result.totalBallots, 4)
  })

  it('rezultatul și decriptările parțiale publicate nu se mai pot modifica sau șterge din baza de date', async () => {
    await assert.rejects(sql('UPDATE results SET total_ballots = 0'), /append-only/)
    await assert.rejects(sql('DELETE FROM results'), /append-only/)
    await assert.rejects(sql("UPDATE partial_decryptions SET shares = '[]'"), /append-only/)
    await assert.rejects(sql('DELETE FROM partial_decryptions'), /append-only/)
    await assert.rejects(sql('TRUNCATE results, partial_decryptions'), /append-only/)
    assert.equal((await s.anonymous.getResult(election.id)).totalBallots, 4)
  })

  it('verificatorul public trece pe datele publicate', async () => {
    const b = await s.anonymous.getAuditBundle(election.id)
    const report = await verifyElection(b, { publishedHead: b.head })
    assert.equal(
      report.ok,
      true,
      JSON.stringify(
        report.steps.filter((x) => x.status === 'fail'),
        null,
        2,
      ),
    )
  })

  it('exportul rezultatului (din pachetul de audit) și /health, cu versiunile, pe serverul real', async () => {
    const b = await s.anonymous.getAuditBundle(election.id)
    const x = buildResultExport(b)
    assert.equal(x.result?.totalBallots, b.result!.totalBallots)
    assert.deepEqual(x.board, { seq: b.head.seq, head: b.head.hash })
    const votes = new Map(b.result!.counts.map((c) => [c.candidateId, c.votes]))
    assert.deepEqual(
      x.contests.flatMap((c) => c.options.map((o) => o.votes)),
      b.election.candidates.map((c) => votes.get(c.id) ?? 0),
    )
    assert.match(resultExportCsv(x), new RegExp(`registru_hash,${b.head.hash}`))
    const health = await s.anonymous.health()
    assert.equal(health.ok, true)
    assert.equal(health.protocolVersion, 2)
    assert.equal(health.minAppVersion, '1.0.0')
    assert.equal(health.serverVersion, VERSION)
  })

  it('CNP-urile nu apar nicăieri în clar în baza de date', async () => {
    const dump = await sql<{ t: string }>(`
      SELECT string_agg(x::text, ' ') AS t FROM (
        SELECT row_to_json(e)::text AS x FROM eligible_voters e UNION ALL
        SELECT row_to_json(r)::text FROM registrations r UNION ALL
        SELECT row_to_json(a)::text FROM audit_log a UNION ALL
        SELECT row_to_json(b)::text FROM ballots b
      ) s`)
    for (const cnp of CNPS) assert.ok(!dump.rows[0].t.includes(cnp), `CNP-ul ${cnp} apare în baza de date`)
  })

  it('un administrator rău-intenționat care modifică board-ul direct în baza de date e prins de verificator', async () => {
    await sql('ALTER TABLE ballots DISABLE TRIGGER ballots_append_only')
    try {
      const { rows } = await sql<{ ciphertexts: unknown[] }>('SELECT ciphertexts FROM ballots WHERE election_id = $1 AND seq = 3', [election.id])
      const swapped = [rows[0].ciphertexts[1], rows[0].ciphertexts[0], rows[0].ciphertexts[2]]
      await sql('UPDATE ballots SET ciphertexts = $2 WHERE election_id = $1 AND seq = 3', [election.id, JSON.stringify(swapped)])
    } finally {
      await sql('ALTER TABLE ballots ENABLE TRIGGER ballots_append_only')
    }
    const b = await s.anonymous.getAuditBundle(election.id)
    const report = await verifyElection(b)
    assert.equal(report.ok, false)
    const chain = report.steps.find((x) => x.id === 'chain')!
    assert.equal(chain.failures[0].where, 'buletinul #3')
  })

  it('jurnalul de audit înregistrează acțiunile comisiei (cu numele) și ale trustees, doar pentru comisie', async () => {
    await assert.rejects(s.anonymous.getAuditLog(election.id), rejects(401))
    const log = await s.api.getAuditLog(election.id)
    const actions = log.map((x) => x.action)
    for (const a of [
      'election.create',
      'trustee.key',
      'election.public_key',
      'eligible.import',
      'election.open',
      'voter.register',
      'voter.reregister',
      'election.close',
      'tally.partial',
      'tally.result',
    ]) {
      assert.ok(actions.includes(a), `lipsește ${a}`)
    }
    assert.equal(log.find((x) => x.action === 'election.open')!.actor, 'comisie:Administrator')
  })
})
