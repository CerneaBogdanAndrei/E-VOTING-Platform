// Funcțiile rundei a cincea, pe serverul real cu PostgreSQL: mai multe scrutine pe același buletin,
// revotul („ultimul vot contează”), trustees t-din-n (generare distribuită a cheii, contestație,
// decriptare cu doar t trustees) și autoritatea de înregistrare separată de urnă.

import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import {
  contestGroups,
  fetchAuditBundleStream,
  prepareBallot,
  recoverReceipt,
  submitBallot,
  verifyOwnBallot,
  type Election,
  type TrusteeToken,
} from '@evoting/api'
import {
  dealShares,
  encryptBallot,
  generateCredential,
  generateTrusteeKey,
  makeComplaint,
  openShare,
  partialDecrypt,
  thresholdKey,
  verifyElection,
  verifyRegistration,
  type DkgDealing,
  type TrusteeKeyPair,
} from '@evoting/crypto'
import { registrarKeys } from '../src/config.js'
import { databaseAvailable, electionInput, REGISTRAR_PUBLIC, REGISTRAR_SECRET, rejects, resetDatabase, sql, startServer, type TestServer } from './helpers.js'

const available = await databaseAvailable()
const CNPS = ['5040312170018', '6050101400015', '1960101400011', '6040312170011']

describe('backend: scrutine pe același buletin, revot, t-din-n, autoritatea de înregistrare', { skip: !available }, () => {
  let s: TestServer
  before(async () => {
    await resetDatabase()
    s = await startServer()
  })
  after(async () => {
    await s?.close()
  })

  /** Cheile tuturor trustees (n-din-n), eligibilii și deschiderea. */
  async function openWithKeys(e: Election, tokens: TrusteeToken[]) {
    const keys: TrusteeKeyPair[] = []
    for (const t of tokens) {
      const k = generateTrusteeKey(e.id, t.trusteeId)
      keys.push(k.keyPair)
      await s.api.submitTrusteeKey(e.id, t.token, k.publicKey)
    }
    await s.api.importEligible(e.id, CNPS.join('\n'))
    return { opened: await s.api.openElection(e.id), keys }
  }

  async function vote(e: Election, cnp: string, choice: number | number[]) {
    const v = generateCredential()
    await s.api.registerOcr(e.id, { cnp, credentialPubkey: v.publicKey })
    return { v, receipt: await submitBallot(s.api, e, v, prepareBallot(e, v, choice)) }
  }

  async function tallyAll(e: Election, tokens: TrusteeToken[], keys: TrusteeKeyPair[]) {
    await s.api.closeElection(e.id)
    const aggregate = (await s.api.getTally(e.id)).aggregate!
    for (const [i, t] of tokens.entries()) await s.api.submitPartialDecryption(e.id, t.token, partialDecrypt(keys[i], aggregate))
    return s.api.getResult(e.id)
  }

  it('două scrutine pe buletin: tabela contests, o alegere în fiecare, rezultat corect, verificatorul trece', async () => {
    const { election, trusteeTokens } = await s.api.createElection(
      electionInput({
        candidates: undefined,
        allowBlank: true,
        contests: [
          {
            title: 'Consiliul Facultății',
            candidates: [
              { name: 'Ana', description: '' },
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
      }),
    )
    assert.deepEqual(
      contestGroups(election).map((g) => [g.contest.title, g.candidates.map((c) => c.name)]),
      [
        ['Consiliul Facultății', ['Ana', 'Bogdan', 'Vot alb']],
        ['Senatul', ['Corina', 'Dan', 'Vot alb']],
      ],
    )
    await assert.rejects(s.api.createElection(electionInput({ contests: [{ title: 'X', candidates: [{ name: 'a', description: '' }] }] })), rejects(400))
    // modificarea în configurare: alt titlu pentru al doilea scrutin
    const edited = await s.api.updateElection(election.id, {
      contests: [
        {
          title: 'Consiliul Facultății',
          candidates: [
            { name: 'Ana', description: '' },
            { name: 'Bogdan', description: '' },
          ],
        },
        {
          title: 'Senatul universitar',
          candidates: [
            { name: 'Corina', description: '' },
            { name: 'Dan', description: '' },
          ],
        },
      ],
    })
    assert.equal(edited.contests[1].title, 'Senatul universitar')
    assert.equal(edited.candidates.length, 6)

    const { opened, keys } = await openWithKeys(election, trusteeTokens)
    // un buletin cu o singură alegere (formatul vechi) e refuzat
    const lone = generateCredential()
    await s.api.registerOcr(election.id, { cnp: CNPS[3], credentialPubkey: lone.publicKey })
    const params = { electionId: opened.id, publicKey: opened.publicKey!, candidateCount: opened.candidates.length }
    await assert.rejects(submitBallot(s.api, opened, lone, encryptBallot(params, 0, lone.secretKey, lone.publicKey)), rejects(400, /dovadă a sumei/))
    await vote(opened, CNPS[0], [0, 3])
    await vote(opened, CNPS[1], [1, 3])
    await vote(opened, CNPS[2], [2, 5])
    const result = await tallyAll(opened, trusteeTokens, keys)
    assert.deepEqual(
      opened.candidates.map((c) => result.counts.find((x) => x.candidateId === c.id)!.votes),
      [1, 1, 1, 2, 0, 1],
    )
    const b = await s.api.getAuditBundle(election.id)
    const report = await verifyElection(b)
    assert.equal(report.ok, true, JSON.stringify(report.steps.filter((x) => x.status !== 'ok')))
  })

  it('revotul: refuzat fără setare, permis cu ea; se numără ultimul vot; trigger-ul bazei ține rundele', async () => {
    const strict = await s.api.createElection(electionInput({ title: 'Fără revot' }))
    const { opened: o1 } = await openWithKeys(strict.election, strict.trusteeTokens)
    const { v } = await vote(o1, CNPS[0], 0)
    await assert.rejects(submitBallot(s.api, o1, v, prepareBallot(o1, v, 1)), rejects(409, /a votat deja/))
    // nici direct din SQL: runda 2 e refuzată de trigger fără revot
    const row = (await sql('SELECT * FROM ballots WHERE election_id = $1', [o1.id])).rows[0]
    await assert.rejects(
      sql(
        `INSERT INTO ballots (election_id, seq, credential_pubkey, ciphertexts, proofs, signature, ballot_hash, prev_hash, hash, received_at, round)
         VALUES ($1, 2, $2, $3, $4, $5, $6, $7, 'x', $8, 2)`,
        [o1.id, row.credential_pubkey, JSON.stringify(row.ciphertexts), JSON.stringify(row.proofs), row.signature, row.ballot_hash, row.hash, row.received_at],
      ),
      /nu permite revotul/,
    )

    const { election, trusteeTokens } = await s.api.createElection(electionInput({ title: 'Cu revot', allowRevote: true }))
    assert.equal(election.allowRevote, true)
    const { opened, keys } = await openWithKeys(election, trusteeTokens)
    const first = await vote(opened, CNPS[0], 0)
    const secondBallot = prepareBallot(opened, first.v, 2)
    const second = await submitBallot(s.api, opened, first.v, secondBallot)
    // același buletin, retrimis (o reîncercare după un răspuns pierdut): nu intră a doua oară în registru,
    // altfel verificatorul public l-ar lua drept un buletin vechi pus din nou (auditul din 15 decembrie)
    await assert.rejects(submitBallot(s.api, opened, first.v, secondBallot), rejects(409, /deja primit/))
    await vote(opened, CNPS[1], 2)
    assert.deepEqual(await verifyOwnBallot(s.api, election.id, first.receipt), { status: 'ok', seq: 1, supersededBy: 2 })
    assert.equal((await recoverReceipt(s.api, election.id, first.v.publicKey))?.seq, second.seq)
    const during = await s.api.getElection(election.id)
    assert.deepEqual([during.stats.ballots, during.stats.voters], [3, 2])
    assert.deepEqual(
      (await sql<{ round: number }>('SELECT round FROM ballots WHERE election_id = $1 ORDER BY seq', [election.id])).rows.map((r) => r.round),
      [1, 2, 1],
    )
    const result = await tallyAll(opened, trusteeTokens, keys)
    assert.deepEqual([result.counts.map((c) => c.votes), result.totalBallots], [[0, 0, 2], 2])
    const report = await verifyElection(await s.api.getAuditBundle(election.id))
    assert.equal(report.ok, true, JSON.stringify(report.steps.filter((x) => x.status !== 'ok')))
  })

  it('t-din-n: părți, contestație întemeiată, confirmări, decriptare cu doi din trei trustees', async () => {
    const trustees = [{ name: 'Comisia' }, { name: 'Observatori' }, { name: 'Candidați' }]
    // cu doi trustees, pragul 2 înseamnă „toți”, iar 1 nu e permis
    assert.equal((await s.api.createElection(electionInput({ threshold: 2 }))).election.threshold, null)
    await assert.rejects(s.api.createElection(electionInput({ threshold: 1 })), rejects(400, /trei trustees/))
    const { election, trusteeTokens } = await s.api.createElection(electionInput({ title: 'Prag 2 din 3', trustees, threshold: 2 }))
    assert.equal(election.threshold, 2)
    const keys = []
    for (const t of trusteeTokens) {
      const k = generateTrusteeKey(election.id, t.trusteeId)
      keys.push(k.keyPair)
      await s.api.submitTrusteeKey(election.id, t.token, k.publicKey)
      if (keys.length === 1) {
        await assert.rejects(
          s.api.submitTrusteeDealing(election.id, t.token, { trusteeId: t.trusteeId, commitments: [], shares: [] }),
          rejects(409, /după ce toți/),
        )
      }
    }
    let e = await s.api.getElection(election.id)
    const participants = e.trustees.map((t, k) => ({ trusteeId: t.id, index: k + 1, publicKeyShare: t.publicKeyShare! }))
    const dealings: DkgDealing[] = keys.map((k) => dealShares(election.id, k, 2, participants))
    // trustee-ul 3 trimite o parte stricată pentru trustee-ul 1
    const broken: DkgDealing = JSON.parse(JSON.stringify(dealings[2]))
    broken.shares[0].value = broken.shares[1].value
    await s.api.submitTrusteeDealing(election.id, trusteeTokens[0].token, dealings[0])
    await s.api.submitTrusteeDealing(election.id, trusteeTokens[1].token, dealings[1])
    await assert.rejects(s.api.submitTrusteeDealing(election.id, trusteeTokens[1].token, dealings[1]), rejects(409, /deja/))
    await assert.rejects(
      s.api.submitTrusteeDealing(election.id, trusteeTokens[2].token, { ...dealings[2], commitments: dealings[2].commitments.slice(1) }),
      rejects(400),
    )
    await s.api.submitTrusteeDealing(election.id, trusteeTokens[2].token, broken)
    // o contestație nefondată (împotriva lui 2, care a trimis corect) e refuzată
    await assert.rejects(
      s.api.confirmTrusteeShares(election.id, trusteeTokens[0].token, { complaint: makeComplaint(election.id, keys[0], participants[1]) }),
      rejects(400, /nefondată/),
    )
    assert.equal(openShare(election.id, keys[0], participants[0], participants[2], broken).ok, false)
    await s.api.confirmTrusteeShares(election.id, trusteeTokens[1].token, { ok: true })
    e = await s.api.confirmTrusteeShares(election.id, trusteeTokens[0].token, { complaint: makeComplaint(election.id, keys[0], participants[2]) })
    assert.equal(e.trustees[2].dkg, null)
    assert.ok(e.trustees.every((t) => !t.dkgConfirmed))
    await assert.rejects(s.api.openElection(election.id), rejects(409, /distribuită/))
    // trustee-ul 3 retrimite corect; toți confirmă
    await s.api.submitTrusteeDealing(election.id, trusteeTokens[2].token, dealings[2])
    for (const t of trusteeTokens) e = await s.api.confirmTrusteeShares(election.id, t.token, { ok: true })
    assert.ok(e.trustees.every((t) => t.dkgConfirmed && t.verificationKey))

    await s.api.importEligible(election.id, CNPS.join('\n'))
    const opened = await s.api.openElection(election.id)
    await vote(opened, CNPS[0], 1)
    await vote(opened, CNPS[1], 1)
    await vote(opened, CNPS[2], 0)
    await s.api.closeElection(election.id)
    const aggregate = (await s.api.getTally(election.id)).aggregate!
    // trustee-ul 2 lipsește; 1 și 3 ajung. Cu partea brută xᵢ (nu x'ⱼ) decriptarea e refuzată.
    await assert.rejects(s.api.submitPartialDecryption(election.id, trusteeTokens[0].token, partialDecrypt(keys[0], aggregate)), rejects(400))
    const final = await s.api.getElection(election.id)
    const all = final.trustees.map((t) => ({ trusteeId: t.id, commitments: t.dkg!.commitments, shares: t.dkg!.shares }))
    for (const i of [0, 2]) {
      const share = thresholdKey(election.id, keys[i], participants, all)
      await s.api.submitPartialDecryption(
        election.id,
        trusteeTokens[i].token,
        partialDecrypt({ ...keys[i], secretKey: share.secretKey, publicKeyShare: share.verificationKey }, aggregate),
      )
    }
    const result = await s.api.getResult(election.id)
    assert.deepEqual(
      result.counts.map((c) => c.votes),
      [1, 2, 0],
    )
    const report = await verifyElection(await s.api.getAuditBundle(election.id))
    assert.equal(report.ok, true, JSON.stringify(report.steps.filter((x) => x.status !== 'ok')))
    assert.ok((await s.api.getAuditLog(election.id)).some((x) => x.action === 'trustee.complaint'))
  })

  it('autoritatea de înregistrare: semnează fiecare credential; unul inserat direct în bază nu votează și e prins de verificator', async () => {
    const { election, trusteeTokens } = await s.api.createElection(electionInput({ title: 'Cu autoritate' }))
    assert.equal(election.registrarPublicKey, REGISTRAR_PUBLIC)
    const { opened } = await openWithKeys(election, trusteeTokens)
    const { v } = await vote(opened, CNPS[0], 0)
    const regs = await s.api.getRegistrations(election.id)
    assert.ok(verifyRegistration(REGISTRAR_PUBLIC, election.id, v.publicKey, regs[0].registrarSignature))

    // „administratorul bazei” adaugă un alegător inventat, fără cheia autorității
    const intruder = generateCredential()
    const hmac = (await sql<{ cnp_hmac: string }>('SELECT cnp_hmac FROM eligible_voters WHERE election_id = $1 LIMIT 1 OFFSET 1', [election.id])).rows[0]
      .cnp_hmac
    await sql("INSERT INTO registrations (election_id, cnp_hmac, credential_pubkey, method, trust_level) VALUES ($1, $2, $3, 'ocr', 'optic')", [
      election.id,
      hmac,
      intruder.publicKey,
    ])
    await assert.rejects(submitBallot(s.api, opened, intruder, prepareBallot(opened, intruder, 1)), rejects(403, /autoritatea de înregistrare/))
    const report = await verifyElection(await s.api.getAuditBundle(election.id))
    assert.match(report.steps.find((x) => x.id === 'credentials')!.failures[0].message, /autorității de înregistrare/)
  })

  it('urna și autoritatea rulate separat: fiecare servește doar rutele ei; urna nu are cheia secretă', async () => {
    // aceeași cheie HMAC pentru CNP (autoritatea caută persoana în lista importată de comisie la urnă)
    const box = await startServer({ role: 'ballot-box', registrarSecretKey: null, registrarPublicKey: REGISTRAR_PUBLIC })
    const registrar = await startServer({ role: 'registrar', cnpHmacKey: box.config.cnpHmacKey })
    try {
      const { election, trusteeTokens } = await box.api.createElection(electionInput({ title: 'Separat' }))
      assert.equal(election.registrarPublicKey, REGISTRAR_PUBLIC)
      await assert.rejects(registrar.api.listElections(), rejects(404, /autoritatea de înregistrare/))
      await assert.rejects(
        box.api.registerOcr(election.id, { cnp: CNPS[0], credentialPubkey: generateCredential().publicKey }),
        rejects(404, /autoritatea de înregistrare/),
      )
      for (const t of trusteeTokens) await box.api.submitTrusteeKey(election.id, t.token, generateTrusteeKey(election.id, t.trusteeId).publicKey)
      await box.api.importEligible(election.id, CNPS[0])
      const opened = await box.api.openElection(election.id)
      const v = generateCredential()
      await registrar.api.registerOcr(election.id, { cnp: CNPS[0], credentialPubkey: v.publicKey })
      const receipt = await submitBallot(box.api, opened, v, prepareBallot(opened, v, 1))
      assert.equal(receipt.seq, 1)
      assert.equal((await fetch(`${registrar.url}/health`)).status, 200)
    } finally {
      await registrar.close()
      await box.close()
    }
    // configurarea greșită e oprită la pornire
    assert.throws(() => registrarKeys({ REGISTRAR_SECRET_KEY: REGISTRAR_SECRET }, 'ballot-box'), /nu trebuie să aibă REGISTRAR_SECRET_KEY/)
    assert.throws(() => registrarKeys({}, 'registrar'), /are nevoie de REGISTRAR_SECRET_KEY/)
    assert.throws(() => registrarKeys({ REGISTRAR_SECRET_KEY: REGISTRAR_SECRET, REGISTRAR_PUBLIC_KEY: generateCredential().publicKey }, 'all'), /nu corespunde/)
    assert.deepEqual(registrarKeys({ REGISTRAR_SECRET_KEY: REGISTRAR_SECRET }, 'all'), {
      registrarSecretKey: REGISTRAR_SECRET,
      registrarPublicKey: REGISTRAR_PUBLIC,
    })
  })

  it('scalare: voturile simultane se validează pe fire (BALLOT_WORKERS), iar pachetul de audit în flux e identic', { timeout: 120_000 }, async () => {
    const pooled = await startServer({ ballotWorkers: 2 })
    try {
      const { election, trusteeTokens } = await pooled.api.createElection(electionInput({ title: 'Pe fire' }))
      for (const t of trusteeTokens) await pooled.api.submitTrusteeKey(election.id, t.token, generateTrusteeKey(election.id, t.trusteeId).publicKey)
      await pooled.api.importEligible(election.id, CNPS.join('\n'))
      const opened = await pooled.api.openElection(election.id)
      const voters = await Promise.all(
        CNPS.map(async (cnp) => {
          const v = generateCredential()
          await pooled.api.registerOcr(election.id, { cnp, credentialPubkey: v.publicKey })
          return v
        }),
      )
      // patru voturi deodată, plus unul cu dovezi stricate: respins la fel ca în firul principal
      const receipts = await Promise.all(voters.map((v, k) => submitBallot(pooled.api, opened, v, prepareBallot(opened, v, k % 3))))
      assert.deepEqual(receipts.map((r) => r.seq).sort(), [1, 2, 3, 4])
      const forged = prepareBallot(opened, voters[0], 1)
      forged.ballot.proofs.sum = forged.ballot.proofs.choices[0] as never
      await assert.rejects(submitBallot(pooled.api, opened, voters[0], forged), rejects(400, /Buletin respins/))

      const plain = await pooled.api.getAuditBundle(election.id)
      let seen = 0
      const streamed = await fetchAuditBundleStream(pooled.url, election.id, (n) => (seen = n))
      assert.equal(seen, 4)
      assert.deepEqual(streamed, plain)
      await assert.rejects(fetchAuditBundleStream(pooled.url, 'nu-exista'), rejects(404))
      assert.equal((await verifyElection(streamed)).ok, true)
    } finally {
      await pooled.close()
    }
  })
})
