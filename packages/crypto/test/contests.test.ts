// Mai multe scrutine pe același buletin, revotul („ultimul vot contează”) și autoritatea de înregistrare:
// buletinul, auditul Benaloh și verificatorul public.

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  appendEntry,
  auditBallot,
  combinePartialDecryptions,
  combinePublicKeys,
  computeAggregate,
  countedEntries,
  encryptBallot,
  generateCredential,
  generateTrusteeKey,
  partialDecrypt,
  signRegistration,
  verifyBallot,
  verifyElection,
  type AuditBundle,
  type BoardEntry,
  type ElectionParams,
} from '../src/index.js'
import { clone, simulateElection, testKey } from './helpers.js'

describe('mai multe scrutine pe același buletin', () => {
  const { publicKey } = testKey()
  // Consiliu: 3 opțiuni (pozițiile 0–2), Senat: 2 opțiuni (3–4)
  const params: ElectionParams = { electionId: 'dublu', publicKey, candidateCount: 5, contests: [3, 2] }

  it('o alegere în fiecare scrutin trece; dovada sumei e câte una per scrutin', () => {
    const cred = generateCredential()
    const { ballot, secrets } = encryptBallot(params, [1, 4], cred.secretKey, cred.publicKey)
    assert.deepEqual(verifyBallot(params, ballot), { ok: true })
    assert.equal(ballot.proofs.sum, undefined)
    assert.equal(ballot.proofs.sums?.length, 2)
    assert.deepEqual(auditBallot(params, ballot.ciphertexts, secrets), { ok: true, choice: 1, choices: [1, 4] })
  })

  it('alegeri lipsă, în plus sau în scrutinul greșit sunt refuzate la criptare', () => {
    const cred = generateCredential()
    assert.throws(() => encryptBallot(params, 1, cred.secretKey, cred.publicKey), /câte o opțiune/)
    assert.throws(() => encryptBallot(params, [1, 2], cred.secretKey, cred.publicKey), /scrutinul 2/)
    assert.throws(() => encryptBallot(params, [3, 4], cred.secretKey, cred.publicKey), /scrutinul 1/)
  })

  it('buletinul nu se poate muta pe altă împărțire, iar dovezile de sumă nu se pot omite', () => {
    const cred = generateCredential()
    const { ballot } = encryptBallot(params, [0, 3], cred.secretKey, cred.publicKey)
    assert.equal(verifyBallot({ ...params, contests: [2, 3] }, ballot).ok, false)
    assert.equal(verifyBallot({ ...params, contests: undefined }, ballot).ok, false)
    const noSums = clone(ballot)
    delete noSums.proofs.sums
    assert.match((verifyBallot(params, noSums) as { reason: string }).reason, /dovadă a sumei/)
    const swapped = clone(ballot)
    swapped.proofs.sums = [ballot.proofs.sums![1], ballot.proofs.sums![0]]
    assert.equal(verifyBallot(params, swapped).ok, false)
  })

  it('un singur scrutin păstrează exact formatul vechi (doar `sum`)', () => {
    const cred = generateCredential()
    const single: ElectionParams = { electionId: 'simplu', publicKey, candidateCount: 3, contests: [3] }
    const { ballot } = encryptBallot(single, 2, cred.secretKey, cred.publicKey)
    assert.ok(ballot.proofs.sum && ballot.proofs.sums === undefined)
    assert.deepEqual(verifyBallot({ ...single, contests: undefined }, ballot), { ok: true })
  })
})

/** Un scrutin cu mai multe opțiuni pe buletin și, opțional, revot și autoritate de înregistrare. */
function richElection(opts: { contests: number[]; votes: number[][]; revoters?: number[]; registrar?: boolean }) {
  const id = 'bogat'
  const keys = [generateTrusteeKey(id, 't1'), generateTrusteeKey(id, 't2')]
  const publicKey = combinePublicKeys(keys.map((k) => k.publicKey.publicKeyShare))
  const n = opts.contests.reduce((a, b) => a + b, 0)
  const params: ElectionParams = { electionId: id, publicKey, candidateCount: n, contests: opts.contests }
  const registrar = opts.registrar ? generateCredential() : null
  const creds = opts.votes.map(() => generateCredential())
  const registrations = creds.map((c) => ({
    credentialPubkey: c.publicKey,
    registrarSignature: registrar ? signRegistration(registrar.secretKey, id, c.publicKey) : null,
  }))
  const board: BoardEntry[] = []
  let k = 0
  const cast = (who: number, picks: number[]) =>
    board.push(
      appendEntry(
        id,
        board.at(-1),
        encryptBallot(params, picks, creds[who].secretKey, creds[who].publicKey).ballot,
        new Date(Date.UTC(2026, 11, 3, 10, 0, k++)).toISOString(),
      ),
    )
  opts.votes.forEach((picks, who) => cast(who, picks))
  // revotul: alegătorii din `revoters` votează din nou, cu prima opțiune din fiecare scrutin
  let start = 0
  const firsts = opts.contests.map((size) => {
    const first = start
    start += size
    return first
  })
  for (const who of opts.revoters ?? []) cast(who, firsts)
  const counted = countedEntries(board, !!opts.revoters)
  const aggregate = computeAggregate(n, counted)
  const partials = keys.map((key) => partialDecrypt(key.keyPair, aggregate))
  const counts = combinePartialDecryptions(aggregate, partials, counted.length)
  let pos = 0
  const candidates = opts.contests.flatMap((size, c) =>
    Array.from({ length: size }, () => ({ id: `o${pos + 1}`, position: pos++, name: `Opțiunea ${pos}`, contest: c })),
  )
  const bundle: AuditBundle = {
    election: {
      id,
      publicKey,
      candidates,
      contests: opts.contests.map((_, c) => ({ position: c, title: `Scrutinul ${c + 1}` })),
      allowRevote: !!opts.revoters,
      registrarPublicKey: registrar?.publicKey ?? null,
      trustees: keys.map((key) => ({ id: key.keyPair.trusteeId, publicKeyShare: key.publicKey.publicKeyShare, keyProof: key.publicKey.proof })),
    },
    registrations,
    board,
    tally: { aggregate, partials },
    result: { counts: counts.map((v, j) => ({ candidateId: candidates[j].id, votes: v })), totalBallots: counted.length },
  }
  return { bundle, counts, registrar }
}

describe('verificatorul: scrutine multiple, revot, autoritate de înregistrare', () => {
  it('două scrutine pe buletin: totalurile corecte și suma fiecărui scrutin = numărul de buletine', async () => {
    const sim = richElection({
      contests: [3, 2],
      votes: [
        [0, 3],
        [1, 3],
        [1, 4],
        [2, 4],
      ],
    })
    assert.deepEqual(sim.counts, [1, 2, 1, 2, 2])
    const report = await verifyElection(sim.bundle)
    assert.equal(report.ok, true, JSON.stringify(report.steps.filter((x) => x.status !== 'ok')))
    assert.match(report.steps.find((x) => x.id === 'proofs')!.details[0], /2 scrutine/)
  })

  it('opțiunile unui scrutin amestecate cu ale altuia sunt raportate', async () => {
    const sim = richElection({ contests: [2, 2], votes: [[0, 2]] })
    const bad = clone(sim.bundle)
    bad.election.candidates[1].contest = 1
    bad.election.candidates[2].contest = 0
    const report = await verifyElection(bad)
    assert.match(report.steps.find((x) => x.id === 'proofs')!.failures[0].message, /nu e lângă celelalte/)
  })

  it('revotul: se numără doar ultimul buletin al fiecărui credential', async () => {
    const sim = richElection({ contests: [3], votes: [[2], [2], [1]], revoters: [0, 0, 1] })
    assert.equal(sim.bundle.board.length, 6)
    // alegătorii 0 și 1 au votat apoi opțiunea 0: rămân [0, 0] + [1] ⇒ 2, 1, 0
    assert.deepEqual(sim.counts, [2, 1, 0])
    const report = await verifyElection(sim.bundle)
    assert.equal(report.ok, true, JSON.stringify(report.steps.filter((x) => x.status !== 'ok')))
    assert.match(report.steps.find((x) => x.id === 'credentials')!.details[0], /3 buletine înlocuite/)
    // același board fără revot permis: votul dublu e o fraudă
    const strict = clone(sim.bundle)
    strict.election.allowRevote = false
    const r2 = await verifyElection(strict)
    assert.equal(r2.steps.find((x) => x.id === 'credentials')!.status, 'fail')
  })

  it('autoritatea de înregistrare: o înregistrare nesemnată (alegător inventat) e prinsă', async () => {
    const sim = richElection({ contests: [3], votes: [[0], [1]], registrar: true })
    const ok = await verifyElection(sim.bundle)
    assert.equal(ok.ok, true)
    assert.match(ok.steps.find((x) => x.id === 'credentials')!.details.join(' '), /semnate de autoritatea de înregistrare/)
    const invented = clone(sim.bundle)
    const fake = generateCredential()
    invented.registrations.push({ credentialPubkey: fake.publicKey, registrarSignature: signRegistration(fake.secretKey, 'bogat', fake.publicKey) })
    const report = await verifyElection(invented)
    assert.match(report.steps.find((x) => x.id === 'credentials')!.failures[0].message, /autorității de înregistrare/)
  })

  it('scrutinele vechi (un scrutin, fără revot și fără autoritate) trec neschimbat', async () => {
    const sim = simulateElection('vechi', 3, [0, 1, 2, 2])
    assert.equal((await verifyElection(sim.bundle)).ok, true)
  })
})
