// Active Authentication cu provocarea serverului (limita A8 din auditul criptografic), pe PostgreSQL real: la un
// scrutin „doar NFC”, cipul care are DG15 trebuie să semneze provocarea dată de server chiar înaintea înscrierii.
// Provocarea e legată de scrutin, de unică folosință și expiră; o semnătură veche (aleasă de telefon) nu mai ajunge.
// Cipurile de test au chei AA (P-256, ca multe CEI), iar cele fără DG15 arată politica „dacă e disponibilă”.

import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import { ApiError, buildTd1, bytesToBase64, base64ToBytes, generateCnp, type Election } from '@evoting/api'
import { generateCredential } from '@evoting/crypto'
import { createTestChip, createTestChipWithKeys } from '../src/nfc/test-pki.js'
import { databaseAvailable, electionInput, rejects, resetDatabase, sql, startServer, type TestServer } from './helpers.js'

const available = await databaseAvailable()
// CNP-uri reproductibile (aceleași la fiecare rulare)
let seed = 2026
const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
const people = Array.from({ length: 8 }, (_, i) => {
  const cnp = generateCnp(rand)
  return { cnp, mrz: buildTd1({ surname: 'Test', givenNames: `Alegator${i}`, documentNumber: `GL${String(1000000 + i)}`, cnp, sex: 'F', expiry: '330101' }) }
})

/** Eroarea e un 400 cu codul stabil dat (și, opțional, un mesaj care se potrivește). */
const code = (expected: string, pattern?: RegExp) => (err: unknown) => {
  rejects(400, pattern)(err)
  assert.equal((err as ApiError).code, expected)
  return true
}

describe('backend: Active Authentication cu provocarea serverului', { skip: !available }, () => {
  let s: TestServer
  let nfcOnly: Election
  let strict: Election
  let open: Election

  before(async () => {
    await resetDatabase()
    s = await startServer()
    const csv = people.map((p) => p.cnp).join('\n')
    nfcOnly = (await s.api.createElection(electionInput({ title: 'Doar NFC', requireNfc: true }))).election
    strict = (await s.api.createElection(electionInput({ title: 'Doar NFC, AA obligatorie', requireNfc: true, activeAuthentication: 'required' }))).election
    open = (await s.api.createElection(electionInput({ title: 'Cu OCR sau NFC' }))).election
    for (const e of [nfcOnly, strict, open]) await s.api.importEligible(e.id, csv)
  })
  after(async () => {
    await s?.close()
  })

  it('politica se alege la creare (implicit „dacă e disponibilă”), se schimbă în configurare și se validează', async () => {
    assert.equal(nfcOnly.activeAuthentication, 'if-available')
    assert.equal(strict.activeAuthentication, 'required')
    assert.equal(open.activeAuthentication, 'if-available')
    const changed = await s.api.updateElection(open.id, { activeAuthentication: 'required' })
    assert.equal(changed.activeAuthentication, 'required')
    assert.equal((await s.api.updateElection(open.id, { activeAuthentication: 'if-available' })).activeAuthentication, 'if-available')
    await assert.rejects(s.api.updateElection(open.id, { activeAuthentication: 'mereu' as never }), rejects(400, /Active Authentication/))
  })

  it('cipul cu DG15 semnează provocarea serverului: înscris, confirmat „active-authentication-server”; provocarea e de unică folosință', async () => {
    const chip = await createTestChipWithKeys(s.pki, people[0].mrz)

    // dovezile de la citirea profilului (provocarea aleasă de telefon) nu mai ajung la un scrutin „doar NFC”
    await assert.rejects(
      s.api.registerNfc(nfcOnly.id, { dg1: chip.dg1, sod: chip.sod, chip: chip.chip, credentialPubkey: generateCredential().publicKey }),
      code('AA_CHALLENGE_REQUIRED', /provocarea serverului/),
    )

    const challenge = await s.anonymous.requestNfcChallenge(nfcOnly.id)
    assert.match(challenge.id, /^nfc-[0-9a-f]{24}$/)
    assert.equal(base64ToBytes(challenge.challenge).length, 8)
    assert.ok(new Date(challenge.expiresAt).getTime() - Date.now() <= 300_000)
    const signature = bytesToBase64(chip.signChallenge(base64ToBytes(challenge.challenge)))
    const evidence = { ...chip.chip, aaChallenge: challenge.challenge, aaSignature: signature, aaChallengeId: challenge.id }
    const reg = await s.api.registerNfc(nfcOnly.id, { dg1: chip.dg1, sod: chip.sod, chip: evidence, credentialPubkey: generateCredential().publicKey })
    assert.equal(reg.chipCheck, 'active-authentication-server')
    const { rows } = await sql<{ payload: { chip: string } }>("SELECT payload FROM audit_log WHERE election_id = $1 AND action = 'voter.register'", [
      nfcOnly.id,
    ])
    assert.equal(rows[0].payload.chip, 'active-authentication-server')

    // aceeași provocare, a doua oară (de exemplu o înregistrare reluată de altcineva): refuzată
    await assert.rejects(
      s.api.registerNfc(nfcOnly.id, { dg1: chip.dg1, sod: chip.sod, chip: evidence, credentialPubkey: generateCredential().publicKey }),
      code('AA_CHALLENGE_INVALID', /a fost deja folosită/),
    )
  })

  it('provocarea altui scrutin, una expirată, alta decât cea semnată sau o semnătură greșită: refuzate', async () => {
    const chip = await createTestChipWithKeys(s.pki, people[1].mrz)
    const register = (evidence: object) =>
      s.api.registerNfc(nfcOnly.id, { dg1: chip.dg1, sod: chip.sod, chip: { ...chip.chip, ...evidence }, credentialPubkey: generateCredential().publicKey })
    const signed = (c: { challenge: string }) => bytesToBase64(chip.signChallenge(base64ToBytes(c.challenge)))

    const other = await s.anonymous.requestNfcChallenge(open.id)
    await assert.rejects(
      register({ aaChallengeId: other.id, aaChallenge: other.challenge, aaSignature: signed(other) }),
      code('AA_CHALLENGE_INVALID', /nu există la acest scrutin/),
    )

    const expired = await s.anonymous.requestNfcChallenge(nfcOnly.id)
    await sql("UPDATE nfc_challenges SET expires_at = now() - interval '1 second' WHERE id = $1", [expired.id])
    await assert.rejects(
      register({ aaChallengeId: expired.id, aaChallenge: expired.challenge, aaSignature: signed(expired) }),
      code('AA_CHALLENGE_INVALID', /a expirat/),
    )

    // telefonul trimite ID-ul provocării serverului, dar cipul a semnat alt nonce (de exemplu o semnătură înregistrată)
    const fresh = await s.anonymous.requestNfcChallenge(nfcOnly.id)
    await assert.rejects(register({ aaChallengeId: fresh.id, aaChallenge: undefined }), code('AA_INVALID', /nu acoperă provocarea/))
    const another = await s.anonymous.requestNfcChallenge(nfcOnly.id)
    await assert.rejects(register({ aaChallengeId: another.id, aaChallenge: chip.chip.aaChallenge }), code('AA_CHALLENGE_INVALID', /altă provocare/))

    // cheia AA a altui cip (o copie a datelor pe un cip cu altă cheie): DG15 nu mai corespunde SOD-ului
    const clone = await createTestChipWithKeys(s.pki, people[1].mrz)
    const last = await s.anonymous.requestNfcChallenge(nfcOnly.id)
    await assert.rejects(
      register({
        dg15: clone.chip.dg15,
        aaChallengeId: last.id,
        aaChallenge: last.challenge,
        aaSignature: bytesToBase64(clone.signChallenge(base64ToBytes(last.challenge))),
      }),
      rejects(400, /hash-ul DG15/),
    )
    // nicio provocare folosită nu mai poate fi refolosită, nici după un eșec
    await assert.rejects(
      register({ aaChallengeId: fresh.id, aaChallenge: fresh.challenge, aaSignature: signed(fresh) }),
      code('AA_CHALLENGE_INVALID', /deja folosită/),
    )
  })

  it('documentul fără DG15: acceptat la „dacă e disponibilă”, refuzat la „obligatorie” (AA_UNSUPPORTED)', async () => {
    const plain = await createTestChip(s.pki, people[2].mrz)
    const reg = await s.api.registerNfc(nfcOnly.id, { ...plain, chip: { dataGroups: [1, 2] }, credentialPubkey: generateCredential().publicKey })
    assert.equal(reg.method, 'nfc')
    assert.equal(reg.chipCheck, undefined)
    await assert.rejects(s.api.registerNfc(strict.id, { ...plain, credentialPubkey: generateCredential().publicKey }), code('AA_UNSUPPORTED', /DG15 lipsește/))
    // la „obligatorie”, cipul cu DG15 trece doar cu provocarea serverului
    const chip = await createTestChipWithKeys(s.pki, people[3].mrz)
    const challenge = await s.anonymous.requestNfcChallenge(strict.id)
    const signature = bytesToBase64(chip.signChallenge(base64ToBytes(challenge.challenge)))
    const ok = await s.api.registerNfc(strict.id, {
      dg1: chip.dg1,
      sod: chip.sod,
      chip: { ...chip.chip, aaChallengeId: challenge.id, aaChallenge: challenge.challenge, aaSignature: signature },
      credentialPubkey: generateCredential().publicKey,
    })
    assert.equal(ok.chipCheck, 'active-authentication-server')
  })

  it('la scrutinele cu OCR rămân dovezile de la citire; provocarea se cere doar în configurare sau cu votul deschis', async () => {
    const chip = await createTestChipWithKeys(s.pki, people[4].mrz)
    const reg = await s.api.registerNfc(open.id, { dg1: chip.dg1, sod: chip.sod, chip: chip.chip, credentialPubkey: generateCredential().publicKey })
    assert.equal(reg.chipCheck, 'active-authentication')
    await sql("UPDATE elections SET status = 'cancelled', cancelled_at = now(), cancel_reason = 'test: provocarea refuzată' WHERE id = $1", [open.id])
    await assert.rejects(s.anonymous.requestNfcChallenge(open.id), rejects(409, /s-a închis/))
    await assert.rejects(s.anonymous.requestNfcChallenge('nu-exista'), rejects(404))
    // provocările nu păstrează nimic despre persoană: doar scrutinul, nonce-ul și orele
    const { rows } = await sql<{ columns: string[] }>(
      "SELECT array_agg(column_name::text ORDER BY ordinal_position) AS columns FROM information_schema.columns WHERE table_name = 'nfc_challenges'",
    )
    assert.deepEqual(rows[0].columns, ['id', 'election_id', 'nonce', 'created_at', 'expires_at', 'used_at'])
  })
})
