// Protocolul 2 (versiunea 1.0): codificarea cu lungimi, pseudonimul CNP per scrutin, angajamentele cheilor
// trustees (A4), jurnalul de audit cu lanț de hash-uri și marca de timp de la închidere, în verificatorul public.

import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { describe, it } from 'node:test'
import {
  appendAuditEntry,
  auditEntryHash,
  auditGenesis,
  boardTimestampImprint,
  bytesToHex,
  checkAuditChain,
  cnpFingerprint,
  cnpHmac,
  cnpPseudonym,
  generateTrusteeKey,
  hashParts,
  keyCommitment,
  lengthPrefixed,
  matchesCommitment,
  sha256Hex,
  TIMESTAMP_CLOCK_SKEW_MS,
  verifyElection,
  type AuditBundle,
  type AuditChainEntry,
  type BoardTimestamp,
} from '../src/index.js'
import { clone, simulateElection } from './helpers.js'

const KEY = 'ab'.repeat(32)

/** Un scrutin simulat în protocolul 2: angajamentele cheilor, jurnalul cu lanț și o marcă de timp de test. */
function v2Bundle(): AuditBundle {
  const sim = simulateElection('scrutin-v2', 2, [0, 1, 1, 0, 1])
  const bundle = clone(sim.bundle)
  bundle.election.protocolVersion = 2
  bundle.election.status = 'tallied'
  for (const t of bundle.election.trustees) {
    t.keyCommitment = keyCommitment(bundle.election.id, { trusteeId: t.id, publicKeyShare: t.publicKeyShare!, proof: t.keyProof! })
  }
  const log: AuditChainEntry[] = []
  const add = (actor: string, action: string, payload: unknown = null) =>
    log.push(
      appendAuditEntry(bundle.election.id, log.at(-1), {
        actor,
        action,
        payload: payload === null ? '' : JSON.stringify(payload),
        createdAt: new Date(Date.UTC(2026, 11, 16, 9, 0, log.length)).toISOString(),
      }),
    )
  add('comisie', 'election.create', { title: 'Test' })
  for (const t of bundle.election.trustees) add(`trustee:${t.id}`, 'trustee.commit', { commitment: t.keyCommitment })
  for (const t of bundle.election.trustees) add(`trustee:${t.id}`, 'trustee.key', { publicKeyShare: t.publicKeyShare })
  add('server', 'election.close')
  bundle.auditLog = log
  const head = bundle.board.at(-1)!.hash
  bundle.timestamp = { boardSeq: bundle.board.length, boardHead: head, tsaUrl: 'https://tsa.test', token: 'AA==', genTime: '2026-12-16T10:00:00.000Z' }
  return bundle
}

describe('protocolul 2', () => {
  it('codificarea cu lungimi: 4 octeți big-endian, apoi UTF-8; părțile nu se pot amesteca', () => {
    // lungimea 2, „ab”, lungimea 2 (ș are doi octeți în UTF-8), „ș”
    assert.equal(bytesToHex(lengthPrefixed(['ab', 'ș'])), '00000002616200000002c899')
    assert.notEqual(hashParts(['ab', 'c']), hashParts(['a', 'bc']))
    assert.equal(hashParts(['x']), sha256Hex(lengthPrefixed(['x'])))
  })

  it('pseudonimul CNP-ului diferă de la un scrutin la altul și se reface cu HMAC-SHA256 obișnuit', () => {
    const cnp = '1960523410012'
    const a = cnpPseudonym(KEY, 'scrutin-a', cnp)
    const b = cnpPseudonym(KEY, 'scrutin-b', cnp)
    assert.notEqual(a, b)
    const expected = createHmac('sha256', Buffer.from(KEY, 'hex'))
      .update(Buffer.from(lengthPrefixed(['evoting/v2/cnp-pseudonym', 'scrutin-a', cnp])))
      .digest('hex')
    assert.equal(a, expected)
    // protocolul 1 rămâne amprenta veche, aceeași la toate scrutinele
    assert.equal(cnpFingerprint(KEY, { id: 'scrutin-a', protocolVersion: 1 }, cnp), cnpHmac(KEY, cnp))
    assert.equal(cnpFingerprint(KEY, { id: 'scrutin-a', protocolVersion: 2 }, cnp), a)
  })

  it('angajamentul cheii: se potrivește doar cu cheia și dovada angajate, pentru același scrutin și trustee', () => {
    const { publicKey } = generateTrusteeKey('scrutin-c', 't1')
    const other = generateTrusteeKey('scrutin-c', 't1').publicKey
    const c = keyCommitment('scrutin-c', publicKey)
    assert.match(c, /^[0-9a-f]{64}$/)
    assert.equal(matchesCommitment('scrutin-c', publicKey, c), true)
    assert.equal(matchesCommitment('scrutin-c', publicKey, c.toUpperCase()), true)
    assert.equal(matchesCommitment('scrutin-c', other, c), false)
    assert.equal(matchesCommitment('scrutin-d', publicKey, c), false)
    assert.equal(matchesCommitment('scrutin-c', { ...publicKey, trusteeId: 't2' }, c), false)
  })

  it('lanțul jurnalului: legat de geneza scrutinului; orice intrare modificată, scoasă sau mutată e prinsă', () => {
    const log = v2Bundle().auditLog!
    assert.equal(log[0].prevHash, auditGenesis('scrutin-v2'))
    assert.notEqual(auditGenesis('scrutin-v2'), auditGenesis(null))
    assert.deepEqual(checkAuditChain('scrutin-v2', log), [])
    assert.equal(log[1].hash, auditEntryHash('scrutin-v2', log[1]))

    const edited = clone(log)
    // altă primă cifră a angajamentului (aleator, deci poate începe chiar cu 0): intrarea e mereu alta
    edited[2].payload = edited[2].payload.replace(/"commitment":"([0-9a-f])/, (_, c: string) => `"commitment":"${c === '0' ? '1' : '0'}`)
    assert.notEqual(edited[2].payload, log[2].payload)
    assert.match(checkAuditChain('scrutin-v2', edited)[0].message, /modificată/)
    const removed = log.filter((_, k) => k !== 3)
    assert.ok(checkAuditChain('scrutin-v2', removed).some((p) => /Poziție/.test(p.message)))
    // copiat în alt scrutin: geneza diferă
    assert.ok(checkAuditChain('alt-scrutin', log).length > 0)
  })

  it('verificatorul: un scrutin în protocolul 2 trece toți pașii, cu marca de timp verificată de funcția injectată', async () => {
    const bundle = v2Bundle()
    let seen: { ts: BoardTimestamp; imprint: string } | null = null
    const report = await verifyElection(bundle, {
      timestamp: async (ts, statement) => {
        seen = { ts, imprint: sha256Hex(statement) }
        return { ok: true, details: ['semnătura autorității e validă'], problems: [] }
      },
    })
    assert.equal(report.ok, true, JSON.stringify(report.steps.filter((s) => s.status !== 'ok')))
    assert.deepEqual(
      report.steps.map((s) => [s.id, s.status]),
      [
        ['keys', 'ok'],
        ['chain', 'ok'],
        ['timestamp', 'ok'],
        ['credentials', 'ok'],
        ['proofs', 'ok'],
        ['aggregate', 'ok'],
        ['decryption', 'ok'],
        ['audit', 'ok'],
      ],
    )
    assert.equal(seen!.imprint, boardTimestampImprint('scrutin-v2', bundle.board.length, bundle.board.at(-1)!.hash))
    // fără funcția injectată (de exemplu pe telefon): pasul e sărit, nu picat
    const plain = await verifyElection(bundle)
    assert.equal(plain.ok, true)
    assert.equal(plain.steps.find((s) => s.id === 'timestamp')!.status, 'skipped')
  })

  it('verificatorul: ora mărcii poate fi cu puțin înaintea ultimului buletin (ceasuri diferite), nu cu mult', async () => {
    const ok = { ok: true, details: [], problems: [] }
    const at = (bundle: AuditBundle, deltaMs: number) => {
      const last = Date.parse(bundle.board.at(-1)!.receivedAt)
      bundle.timestamp = { ...bundle.timestamp!, genTime: new Date(last + deltaMs).toISOString() }
      return bundle
    }
    const step = async (bundle: AuditBundle) => (await verifyElection(bundle, { timestamp: async () => ok })).steps.find((s) => s.id === 'timestamp')!
    // ceasul serverului cu o secundă înainte (sau autoritatea care rotunjește la secundă): trece
    assert.equal((await step(at(v2Bundle(), -1_000))).status, 'ok')
    assert.equal((await step(at(v2Bundle(), -TIMESTAMP_CLOCK_SKEW_MS))).status, 'ok')
    // marca cu mult înaintea buletinelor pe care le acoperă: pică, cu motivul
    const late = await step(at(v2Bundle(), -TIMESTAMP_CLOCK_SKEW_MS - 1))
    assert.equal(late.status, 'fail')
    assert.match(late.failures[0].message, /mai veche decât ultimul buletin/)
  })

  it('verificatorul: o cheie care nu corespunde angajamentului pică', async () => {
    const bundle = v2Bundle()
    bundle.election.trustees[1].keyCommitment = 'ff'.repeat(32)
    const report = await verifyElection(bundle)
    assert.equal(report.steps.find((s) => s.id === 'keys')!.status, 'fail')
    assert.match(report.steps.find((s) => s.id === 'keys')!.failures[0].message, /angajamentului/)
    const missing = v2Bundle()
    missing.election.trustees[0].keyCommitment = null
    assert.equal((await verifyElection(missing)).steps.find((s) => s.id === 'keys')!.status, 'fail')
  })

  it('verificatorul: un scrutin în configurare, cu chei încă netrimise, nu pică; o dovadă greșită pică și atunci', async () => {
    const draft = v2Bundle()
    draft.election.status = 'draft'
    draft.election.publicKey = null
    draft.election.trustees[1].publicKeyShare = null
    draft.election.trustees[1].keyProof = null
    draft.board = []
    draft.registrations = []
    draft.tally = null
    draft.result = null
    draft.timestamp = null
    const report = await verifyElection(draft)
    const keys = report.steps.find((s) => s.id === 'keys')!
    assert.equal(report.ok, true, JSON.stringify(report.steps.filter((s) => s.status === 'fail')))
    assert.equal(keys.status, 'skipped')
    assert.match(keys.details[0], /în configurare: 1 trustee nu și-a trimis încă cheia/)
    // după deschidere, aceeași cheie lipsă e o problemă
    const open = clone(draft)
    open.election.status = 'open'
    assert.equal((await verifyElection(open)).steps.find((s) => s.id === 'keys')!.status, 'fail')
    // în configurare, o cheie trimisă cu dovada greșită tot pică
    const bad = clone(draft)
    bad.election.trustees[0].keyProof = { ...bad.election.trustees[0].keyProof!, s: bad.election.trustees[0].keyProof!.c }
    assert.equal((await verifyElection(bad)).steps.find((s) => s.id === 'keys')!.status, 'fail')
    // numeralul acordat în raport
    assert.match((await verifyElection(v2Bundle())).steps.find((s) => s.id === 'chain')!.details[0], /^5 intrări legate corect/)
  })

  it('verificatorul: o cheie dezvăluită înaintea ultimului angajament e prinsă în jurnal', async () => {
    const bundle = v2Bundle()
    const log = bundle.auditLog!
    // ordinea reală, dar cu prima cheie dezvăluită înaintea ultimului angajament, lanțul refăcut corect
    const order = [log[0], log[1], log[2], log[4], log[3], log[5], log[6], log[7]]
    const rebuilt: AuditChainEntry[] = []
    for (const e of order) rebuilt.push(appendAuditEntry('scrutin-v2', rebuilt.at(-1), { ...e, createdAt: e.createdAt }))
    rebuilt.forEach((e, k) => (e.createdAt = new Date(Date.UTC(2026, 11, 16, 9, 0, k)).toISOString()))
    const fixed: AuditChainEntry[] = []
    for (const e of rebuilt) fixed.push(appendAuditEntry('scrutin-v2', fixed.at(-1), e))
    bundle.auditLog = fixed
    const audit = (await verifyElection(bundle)).steps.find((s) => s.id === 'audit')!
    assert.equal(audit.status, 'fail')
    assert.match(audit.failures.map((f) => f.message).join(' '), /dezvăluită înainte/)
  })

  it('verificatorul: jurnalul lipsă la protocolul 2 pică; marca de timp pe alt registru pică', async () => {
    const noLog = v2Bundle()
    noLog.auditLog = null
    assert.equal((await verifyElection(noLog)).steps.find((s) => s.id === 'audit')!.status, 'fail')

    const shortStamp = v2Bundle()
    shortStamp.timestamp = { ...shortStamp.timestamp!, boardSeq: 2, boardHead: shortStamp.board[1].hash }
    const s1 = (await verifyElection(shortStamp)).steps.find((s) => s.id === 'timestamp')!
    assert.equal(s1.status, 'fail')
    assert.match(s1.failures[0].message, /acoperă 2 buletine/)

    const rewritten = v2Bundle()
    rewritten.timestamp = { ...rewritten.timestamp!, boardHead: 'aa'.repeat(32) }
    assert.match((await verifyElection(rewritten)).steps.find((s) => s.id === 'timestamp')!.failures[0].message, /rescris/)

    const badSignature = await verifyElection(v2Bundle(), { timestamp: async () => ({ ok: false, details: [], problems: ['Semnătura TSA nu e validă'] }) })
    assert.equal(badSignature.ok, false)

    const none = v2Bundle()
    none.timestamp = null
    assert.equal((await verifyElection(none)).steps.find((s) => s.id === 'timestamp')!.status, 'skipped')
    assert.equal((await verifyElection(none, { requireTimestamp: true })).steps.find((s) => s.id === 'timestamp')!.status, 'fail')
  })
})
