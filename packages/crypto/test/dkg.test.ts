// Trustees t-din-n: generarea distribuită a cheii (rundele 2 și 3), contestațiile și decriptarea cu
// oricare t trustees, combinată prin interpolare Lagrange; plus verificatorul public pe un asemenea scrutin.

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  appendEntry,
  checkComplaint,
  checkDealing,
  combinePartialDecryptions,
  combinePublicKeys,
  computeAggregate,
  dealShares,
  encryptBallot,
  generateCredential,
  generateTrusteeKey,
  lagrangeCoefficients,
  makeComplaint,
  openShare,
  partialDecrypt,
  scalarFromHex,
  scalarToHex,
  thresholdKey,
  verificationKey,
  verifyElection,
  verifyPartialDecryption,
  type AuditBundle,
  type BoardEntry,
  type DkgDealing,
  type DkgParticipant,
  type ElectionParams,
} from '../src/index.js'
import { clone } from './helpers.js'

const E = 'scrutin-prag'

/** n trustees, pragul t: rundele 1–3 ale protocolului, toate cinstite. */
function setup(n: number, t: number) {
  const keys = Array.from({ length: n }, (_, i) => generateTrusteeKey(E, `t${i + 1}`))
  const participants: DkgParticipant[] = keys.map((k, i) => ({ trusteeId: k.keyPair.trusteeId, index: i + 1, publicKeyShare: k.publicKey.publicKeyShare }))
  const dealings = keys.map((k) => dealShares(E, k.keyPair, t, participants))
  const shares = keys.map((k) => thresholdKey(E, k.keyPair, participants, dealings))
  const publicKey = combinePublicKeys(participants.map((p) => p.publicKeyShare))
  return { keys, participants, dealings, shares, publicKey }
}

/** Un scrutin t-din-n complet: voturi, agregat și decriptarea de către trustees `who` (indici 1…n). */
function thresholdElection(n: number, t: number, votes: number[], who: number[]) {
  const s = setup(n, t)
  const params: ElectionParams = { electionId: E, publicKey: s.publicKey, candidateCount: 3 }
  const registrations: { credentialPubkey: string }[] = []
  const board: BoardEntry[] = []
  votes.forEach((choice, k) => {
    const cred = generateCredential()
    registrations.push({ credentialPubkey: cred.publicKey })
    board.push(
      appendEntry(
        E,
        board.at(-1),
        encryptBallot(params, choice, cred.secretKey, cred.publicKey).ballot,
        new Date(Date.UTC(2026, 11, 3, 9, 0, k)).toISOString(),
      ),
    )
  })
  const aggregate = computeAggregate(3, board)
  const partials = who.map((i) =>
    partialDecrypt({ trusteeId: `t${i}`, electionId: E, secretKey: s.shares[i - 1].secretKey, publicKeyShare: s.shares[i - 1].verificationKey }, aggregate),
  )
  const counts = combinePartialDecryptions(aggregate, partials, board.length, lagrangeCoefficients(who))
  const candidates = [0, 1, 2].map((j) => ({ id: `c${j + 1}`, position: j, name: `Candidat ${j + 1}` }))
  const bundle: AuditBundle = {
    election: {
      id: E,
      publicKey: s.publicKey,
      candidates,
      threshold: t,
      trustees: s.keys.map((k, i) => ({
        id: k.keyPair.trusteeId,
        publicKeyShare: k.publicKey.publicKeyShare,
        keyProof: k.publicKey.proof,
        dkg: { commitments: s.dealings[i].commitments, shares: s.dealings[i].shares },
        dkgConfirmed: true,
      })),
    },
    registrations,
    board,
    tally: { aggregate, partials },
    result: { counts: counts.map((v, j) => ({ candidateId: candidates[j].id, votes: v })), totalBallots: board.length },
  }
  return { ...s, bundle, counts }
}

describe('trustees t-din-n (generare distribuită a cheii, Pedersen/Feldman)', () => {
  it('fiecare parte se deschide și corespunde angajamentelor; cheile de verificare sunt x′ⱼG', () => {
    const s = setup(4, 3)
    for (const d of s.dealings)
      assert.equal(
        checkDealing(
          d,
          3,
          s.participants.find((p) => p.trusteeId === d.trusteeId)!,
          s.participants,
        ),
        null,
      )
    for (const [j, me] of s.keys.entries()) {
      for (const [i, dealer] of s.participants.entries()) {
        const opened = openShare(E, me.keyPair, s.participants[j], dealer, s.dealings[i])
        assert.ok(opened.ok)
      }
      assert.equal(s.shares[j].verificationKey, verificationKey(s.dealings, j + 1))
    }
  })

  it('oricare t trustees reconstituie aceeași cheie secretă x = Σxᵢ; t − 1 nu', () => {
    const s = setup(5, 3)
    const x = s.keys.reduce((acc, k) => acc + scalarFromHex(k.keyPair.secretKey), 0n)
    const combine = (who: number[]) => {
      const l = lagrangeCoefficients(who)
      return scalarToHex(who.reduce((acc, i, k) => acc + l[k] * scalarFromHex(s.shares[i - 1].secretKey), 0n))
    }
    for (const who of [
      [1, 2, 3],
      [2, 4, 5],
      [1, 3, 5],
      [1, 2, 3, 4, 5],
    ]) {
      assert.equal(combine(who), scalarToHex(x), who.join(','))
    }
    assert.notEqual(combine([1, 2]), scalarToHex(x))
  })

  it('decriptarea cu oricare t trustees dă rezultatul corect, iar verificatorul public trece', async () => {
    const votes = [0, 1, 1, 2, 1, 0, 1]
    for (const who of [
      [1, 2],
      [2, 3],
      [3, 1],
    ]) {
      const sim = thresholdElection(3, 2, votes, who)
      assert.deepEqual(sim.counts, [2, 4, 1])
      const report = await verifyElection(sim.bundle)
      assert.equal(report.ok, true, JSON.stringify(report.steps.filter((x) => x.status !== 'ok')))
      assert.match(report.steps.find((x) => x.id === 'decryption')!.details.join(' '), /pragul: 2 din 3/)
    }
  })

  it('o decriptare cu partea brută xᵢ (în loc de x′ⱼ) sau sub prag e prinsă de verificator', async () => {
    const sim = thresholdElection(3, 2, [0, 1, 2], [1, 2])
    const raw = clone(sim.bundle)
    raw.tally!.partials[0] = partialDecrypt(sim.keys[0].keyPair, raw.tally!.aggregate!)
    const r1 = await verifyElection(raw)
    assert.equal(r1.steps.find((x) => x.id === 'decryption')!.status, 'fail')

    const few = clone(sim.bundle)
    few.tally!.partials = few.tally!.partials.slice(0, 1)
    const r2 = await verifyElection(few)
    assert.match(
      r2.steps
        .find((x) => x.id === 'decryption')!
        .failures.map((f) => f.message)
        .join(' '),
      /pragul cere 2/,
    )
  })

  it('o împărțire greșită (Cᵢ₀ ≠ Yᵢ, prea puține angajamente) sau o confirmare lipsă oprește verificarea cheilor', async () => {
    const sim = thresholdElection(3, 2, [0], [1, 2])
    const bad = clone(sim.bundle)
    bad.election.trustees[1].dkg!.commitments = [bad.election.trustees[0].dkg!.commitments[0], bad.election.trustees[1].dkg!.commitments[1]]
    const r1 = await verifyElection(bad)
    assert.equal(r1.steps.find((x) => x.id === 'keys')!.status, 'fail')
    const unconfirmed = clone(sim.bundle)
    unconfirmed.election.trustees[2].dkgConfirmed = false
    const r2 = await verifyElection(unconfirmed)
    assert.match(r2.steps.find((x) => x.id === 'keys')!.failures[0].message, /confirmat/)
  })

  it('o parte trimisă greșit: destinatarul o vede, iar contestația lui se verifică public', () => {
    const s = setup(3, 2)
    // trustee-ul 1 strică partea pentru trustee-ul 2
    const cheat: DkgDealing = clone(s.dealings[0])
    const target = cheat.shares.find((x) => x.to === 't2')!
    target.value = scalarToHex(scalarFromHex(target.value) + 1n)
    const opened = openShare(E, s.keys[1].keyPair, s.participants[1], s.participants[0], cheat)
    assert.equal(opened.ok, false)
    const complaint = makeComplaint(E, s.keys[1].keyPair, s.participants[0])
    assert.equal(checkComplaint(E, s.participants[1], s.participants[0], cheat, complaint).justified, true)
    // aceeași contestație împotriva unei părți corecte e nefondată
    assert.equal(checkComplaint(E, s.participants[1], s.participants[0], s.dealings[0], complaint).justified, false)
    // o contestație cu cheia comună inventată nu trece dovada
    const forged = { ...complaint, sharedKey: s.participants[2].publicKeyShare }
    assert.match(checkComplaint(E, s.participants[1], s.participants[0], cheat, forged).reason, /Dovada cheii comune/)
  })

  it('verifyPartialDecryption funcționează și cu cheia de verificare Y′ⱼ', () => {
    const sim = thresholdElection(3, 2, [1, 1], [2, 3])
    const agg = sim.bundle.tally!.aggregate!
    assert.deepEqual(verifyPartialDecryption(E, sim.shares[1].verificationKey, agg, sim.bundle.tally!.partials[0]), { ok: true })
    assert.equal(verifyPartialDecryption(E, sim.participants[1].publicKeyShare, agg, sim.bundle.tally!.partials[0]).ok, false)
  })
})
