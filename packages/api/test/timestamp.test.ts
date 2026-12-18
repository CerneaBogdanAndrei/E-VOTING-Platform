// Marca de timp RFC 3161: un răspuns real al FreeTSA (păstrat ca fișier, ca testul să nu depindă de internet),
// autoritatea de test (pentru testele serverului) și verificarea folosită de verificatorul public.

import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { bytesToBase64, base64ToBytes } from '../src/index.js'
import {
  buildTimestampRequest,
  createTimestampVerifier,
  FREETSA_ROOT_PEM,
  parseTimestampResponse,
  parseTimestampToken,
  requestTimestamp,
  verifyTimestampToken,
} from '../src/timestamp/index.js'
import { createTestTsa } from '../src/timestamp/test-tsa.js'

const fixture = (name: string) => readFileSync(new URL(`../../test/fixtures/${name}`, import.meta.url))
// declarația marcată la FreeTSA și amprenta ei, SHA-256("evoting-test-imprint")
const FREETSA_STATEMENT = new TextEncoder().encode('evoting-test-imprint')
const FREETSA_IMPRINT = '8726c1655e39783aa9e7a8f3ba40525348c09045b22eebf253f799914622a3bb'
/** O declarație de test și amprenta ei. */
const statementOf = (text: string) => {
  const statement = new TextEncoder().encode(text)
  return { statement, imprint: createHash('sha256').update(statement).digest('hex') }
}

describe('marca de timp RFC 3161', () => {
  it('rădăcina FreeTSA din cod e aceeași cu fișierul .pem (folosit de verificatorul în Python)', () => {
    const pem = readFileSync(new URL('../../src/timestamp/freetsa-root.pem', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
    assert.equal(FREETSA_ROOT_PEM.trim(), pem.trim())
  })

  it('un răspuns real al FreeTSA: amprenta, ora și semnatura trec, până la rădăcina FreeTSA', async () => {
    const token = parseTimestampResponse(new Uint8Array(fixture('freetsa-response.tsr')))
    const parsed = parseTimestampToken(token)
    assert.equal(parsed.imprint, FREETSA_IMPRINT)
    assert.equal(parsed.genTime.toISOString(), '2026-12-16T15:35:05.274Z')
    const check = await verifyTimestampToken(bytesToBase64(token), FREETSA_STATEMENT)
    assert.equal(check.ok, true, check.problems.join('; '))
    assert.match(check.details[0], /freetsa\.org/)
    // aceeași declarație dată ca Buffer din Node (acolo slice() nu copiază): același rezultat
    assert.equal((await verifyTimestampToken(bytesToBase64(token), Buffer.from('evoting-test-imprint'))).ok, true)
    // altă amprentă (alt registru): pică
    const other = await verifyTimestampToken(bytesToBase64(token), new TextEncoder().encode('alt registru'))
    assert.equal(other.ok, false)
    assert.match(other.problems[0], /altă amprentă/)
  })

  it('autoritatea de test: cerere, răspuns, verificare; cu altă rădăcină sau cu un octet schimbat pică', async () => {
    const tsa = await createTestTsa()
    const { statement, imprint } = statementOf('registrul de test')
    const genTime = new Date('2026-12-16T12:00:00.000Z')
    const result = await requestTimestamp('http://tsa.test/', imprint, {
      fetchImpl: (async (_url: string, init: RequestInit) =>
        new Response(new Uint8Array(await tsa.respond(new Uint8Array(init.body as ArrayBuffer), { genTime })))) as unknown as typeof fetch,
    })
    assert.equal(result.genTime, genTime.toISOString())
    const good = await verifyTimestampToken(result.token, statement, [tsa.rootPem])
    assert.equal(good.ok, true, good.problems.join('; '))
    // aceeași marcă, dar fără rădăcina autorității de test (doar FreeTSA): lanțul nu se leagă
    const untrusted = await verifyTimestampToken(result.token, statement)
    assert.equal(untrusted.ok, false)
    // un octet schimbat în mijlocul semnăturii sau al conținutului: pică
    const bytes = base64ToBytes(result.token)
    bytes[bytes.length - 20] ^= 0xff
    assert.equal((await verifyTimestampToken(bytesToBase64(bytes), statement, [tsa.rootPem])).ok, false)
  })

  it('cererea are amprenta și un nonce; un răspuns pentru altă amprentă e refuzat la primire', async () => {
    const tsa = await createTestTsa()
    const req = buildTimestampRequest('ef'.repeat(32))
    assert.ok(req.length > 40)
    await assert.rejects(
      requestTimestamp('http://tsa.test/', '01'.repeat(32), {
        fetchImpl: (async () => new Response(new Uint8Array(await tsa.respond(buildTimestampRequest('02'.repeat(32)))))) as unknown as typeof fetch,
      }),
      /altă amprentă/,
    )
  })

  it('verificatorul public: ora publicată trebuie să fie cea semnată', async () => {
    const tsa = await createTestTsa()
    const { statement, imprint } = statementOf('registrul publicat')
    const token = bytesToBase64(parseTimestampResponse(await tsa.respond(buildTimestampRequest(imprint), { genTime: new Date('2026-12-16T12:00:00Z') })))
    const verify = createTimestampVerifier([tsa.rootPem])
    const ts = { boardSeq: 3, boardHead: 'aa'.repeat(32), tsaUrl: 'http://tsa.test/', token, genTime: '2026-12-16T12:00:00.000Z' }
    assert.equal((await verify(ts, statement)).ok, true)
    const moved = await verify({ ...ts, genTime: '2026-12-15T12:00:00.000Z' }, statement)
    assert.equal(moved.ok, false)
    assert.match(moved.problems.join(' '), /Ora publicată/)
  })
})
