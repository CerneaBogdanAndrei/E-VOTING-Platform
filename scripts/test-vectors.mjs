#!/usr/bin/env node
// Vectorii de test ai protocolului (docs/test-vectors.json), generați din implementarea reală (@evoting/crypto și
// @evoting/api), ca oricine scrie un verificator după docs/SPECIFICATIE.md să-și poată verifica fiecare funcție.
//
// Determinist: scalarii, cheile, ID-urile și orele sunt fixe, iar aleatorul de care au nevoie cei care produc date
// (nonce-urile dovezilor, r-urile criptării, sarea fișierului de cheie) e înlocuit, doar în acest script, cu un
// generator determinist: SHA-512(„evoting/test-vectors/drbg” ‖ etichetă ‖ contor), pe blocuri. Un verificator nu
// are nevoie de aleator; aici contează doar ca fișierul să iasă identic de fiecare dată.
//
//   node scripts/test-vectors.mjs           scrie docs/test-vectors.json (pachetele trebuie construite: npm run build:packages)
//   node scripts/test-vectors.mjs --check   îl reface în memorie și îl compară cu fișierul (pas în CI)
//
// Rezultatele așteptate ale scrutinelor complete (starea fiecărui pas) vin chiar din verificatorul public
// (`verifyElection`), cu rădăcina FreeTSA ca autoritate de timp de încredere.

import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// ───────────── aleatorul determinist (înainte de orice calcul) ─────────────

const realCrypto = globalThis.crypto
let drbgLabel = 'init'
let drbgCounter = 0
let drbgPool = new Uint8Array(0)

/** Pornește un flux nou de octeți „aleatori”, legat doar de etichetă (o secțiune nouă nu le schimbă pe celelalte). */
function reseed(label) {
  drbgLabel = label
  drbgCounter = 0
  drbgPool = new Uint8Array(0)
}

function drbgBytes(n) {
  while (drbgPool.length < n) {
    const block = createHash('sha512').update(`evoting/test-vectors/drbg|${drbgLabel}|${drbgCounter++}`).digest()
    const next = new Uint8Array(drbgPool.length + block.length)
    next.set(drbgPool)
    next.set(block, drbgPool.length)
    drbgPool = next
  }
  const out = drbgPool.slice(0, n)
  drbgPool = drbgPool.slice(n)
  return out
}

Object.defineProperty(globalThis, 'crypto', {
  configurable: true,
  writable: true,
  value: {
    subtle: realCrypto.subtle,
    randomUUID: () => realCrypto.randomUUID(),
    getRandomValues(array) {
      new Uint8Array(array.buffer, array.byteOffset, array.byteLength).set(drbgBytes(array.byteLength))
      return array
    },
  },
})

const crypto = await import('@evoting/crypto')
const api = await import('@evoting/api')
const ts = await import('@evoting/api/timestamp')
const {
  G,
  Q,
  DOMAIN,
  DKG_DOMAIN,
  KEY_COMMITMENT_DOMAIN,
  CNP_PSEUDONYM_DOMAIN,
  AUDIT_DOMAIN,
  AUDIT_GENESIS_DOMAIN,
  BOARD_TIMESTAMP_DOMAIN,
  appendAuditEntry,
  appendEntry,
  auditEntryHash,
  auditGenesis,
  babyStepGiantStep,
  ballotDigest,
  ballotHash,
  ballotSignatureMessage,
  boardTimestampImprint,
  boardTimestampStatement,
  bytesToHex,
  canonicalJson,
  checkComplaint,
  cnpHmac,
  cnpPseudonym,
  combinePartialDecryptions,
  combinePublicKeys,
  computeAggregate,
  computeEntryHash,
  countedEntries,
  credentialPublicKey,
  dealShares,
  encrypt,
  encryptBallot,
  entryToBallot,
  generateTrusteeKey,
  genesisHash,
  hashObject,
  hashParts,
  hashToScalar,
  hexToBytes,
  isCredentialPubkey,
  keyCommitment,
  lagrangeCoefficients,
  lengthPrefixed,
  makeComplaint,
  partialDecrypt,
  pointFromHex,
  pointToHex,
  proveEqualLogs,
  proveSchnorr,
  proveZeroOne,
  randomScalar,
  registrationMessage,
  authMessage,
  scalarFromHex,
  scalarToHex,
  sha256Hex,
  signMessage,
  signRegistration,
  thresholdKey,
  verificationKey,
  verifyBallot,
  verifyEqualLogs,
  verifyElection,
  verifySchnorr,
  verifySignature,
  verifyZeroOne,
} = crypto
const { sealKeyFile, openKeyFile, keyFileAad, bytesToBase64 } = api
const { createTimestampVerifier, FREETSA_ROOT_PEM, parseTimestampResponse, parseTimestampToken, verifyTimestampToken } = ts

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUTPUT = join(root, 'docs', 'test-vectors.json')

function assert(condition, message) {
  if (!condition) throw new Error(`Vectorii de test: ${message}`)
}

const sha256 = (text) => createHash('sha256').update(text).digest('hex')
const utf8Hex = (text) => Buffer.from(text, 'utf8').toString('hex')
/** Un scalar fix, derivat dintr-o etichetă (nu din aleator): SHA-512 redus mod q, nenul. */
const fixedScalar = (label) => {
  const s = BigInt(`0x${createHash('sha512').update(`evoting/test-vectors/scalar|${label}`).digest('hex')}`) % Q
  return s === 0n ? 1n : s
}
const mul = (k) => (k === 0n ? pointToHex(crypto.encodeSmall(0)) : pointToHex(G.multiply(k)))
/** Un număr ca 32 de octeți little-endian, hex. */
const le32 = (n) => {
  const b = new Uint8Array(32)
  for (let i = 0; i < 32; i++) {
    b[i] = Number(n & 0xffn)
    n >>= 8n
  }
  return bytesToHex(b)
}
const clone = (v) => JSON.parse(JSON.stringify(v))

// ───────────── 1. grupul, scalarii, punctele ─────────────

reseed('group')
// RFC 9496, anexa A.1: multiplii generatorului; A.2: codificări nevalide (fiecare e refuzată)
const RFC9496_MULTIPLES = [
  '0000000000000000000000000000000000000000000000000000000000000000',
  'e2f2ae0a6abc4e71a884a961c500515f58e30b6aa582dd8db6a65945e08d2d76',
  '6a493210f7499cd17fecb510ae0cea23a110e8d5b901f8acadd3095c73a3b919',
  '94741f5d5d52755ece4f23f044ee27d5d1ea1e2bd196b462166b16152a9d0259',
  'da80862773358b466ffadfe0b3293ab3d9fd53c5ea6c955358f568322daf6a57',
  'e882b131016b52c1d3337080187cf768423efccbb517bb495ab812c4160ff44e',
  'f64746d3c92b13050ed8d80236a7f0007c3b3f962f5ba793d19a601ebb1df403',
  '44f53520926ec81fbd5a387845beb7df85a96a24ece18738bdcfa6a7822a176d',
  '903293d8f2287ebe10e2374dc1a53e0bc887e592699f02d077d5263cdd55601c',
  '02622ace8f7303a31cafc63f8fc48fdc16e1c8c8d234b2f0d6685282a9076031',
  '20706fd788b2720a1ed2a5dad4952b01f413bcf0e7564de8cdc816689e2db95f',
  'bce83f8ba5dd2fa572864c24ba1810f9522bc6004afe95877ac73241cafdab42',
  'e4549ee16b9aa03099ca208c67adafcafa4c3f3e4e5303de6026e3ca8ff84460',
  'aa52e000df2e16f55fb1032fc33bc42742dad6bd5a8fc0be0167436c5948501f',
  '46376b80f409b29dc2b5f6f0c52591990896e5716f41477cd30085ab7f10301e',
  'e0c418f7c8d9c4cdd7395b93ea124f3ad99021bb681dfc3302a9d99a2e53e64e',
]
const RFC9496_INVALID = [
  // codificări necanonice ale elementului de corp
  '00ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff',
  'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff7f',
  'f3ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff7f',
  'edffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff7f',
  // elemente de corp negative
  '0100000000000000000000000000000000000000000000000000000000000000',
  '01ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff7f',
  'ed57ffd8c914fb201471d1c3d245ce3c746fcbe63a3679d51b6a516ebebe0e20',
  'c34c4e1826e5d403b78e246e88aa051c36ccf0aafebffe137d148a2bf9104562',
  'c940e5a4404157cfb1628b108db051a8d439e1a421394ec4ebccb9ec92a8ac78',
  '47cfc5497c53dc8e61c91d17fd626ffb1c49e2bca94eed052281b510b1117a24',
  'f1c6165d33367351b0da8f6e4511010c68174a03b6581212c71c0e1d026c3c72',
  '87260f7a2f12495118360f02c26a470f450dadf34a413d21042b43b9d93e1309',
  // x² nu e pătrat
  '26948d35ca62e643e26a83177332e6b6afeb9d08e4268b650f1f5bbd8d81d371',
  '4eac077a713c57b4f4397629a4145982c661f48044dd3f96427d40b147d9742f',
  'de6a7b00deadc788eb6b6c8d20c0ae96c2f2019078fa604fee5b87d6e989ad7b',
  'bcab477be20861e01e4a0e295284146a510150d9817763caf1a6f4b422d67042',
  '2a292df7e32cababbd9de088d1d1abec9fc0440f637ed2fba145094dc14bea08',
  'f4a9e534fc0d216c44b218fa0c42d99635a0127ee2e53c712f70609649fdff22',
  '8268436f8c4126196cf64b3c7ddbda90746a378625f9813dd9b8457077256731',
  '2810e5cbc2cc4d4eece54f61c6f69758e289aa7ab440b3cbeaa21995c2f4232b',
  // x·y negativ
  '3eb858e78f5a7254d8c9731174a94f76755fd3941c0ac93735c07ba14579630e',
  'a45fdc55c76448c049a1ab33f17023edfb2be3581e9c7aade8a6125215e04220',
  'd483fe813c6ba647ebbfd3ec41adca1c6130c2beeee9d9bf065c8d151c5f396e',
  '8a2e1d30050198c65a54483123960ccc38aef6848e1ec8f5f780e8523769ba32',
  '32888462f8b486c68ad7dd9610be5192bbeaf3b443951ac1a8118419d9fa097b',
  '227142501b9d4355ccba290404bde41575b037693cef1f438c47f8fbf35d1165',
  '5c37cc491da847cfeb9281d407efc41e15144c876e0170b499a96a22ed31e01e',
  '445425117cb8c90edcbc7c1cc0e74f747f2c1efa5630a967c64f287792a48a4b',
  // s = −1, deci y = 0
  'ecffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff7f',
]
RFC9496_MULTIPLES.forEach((hex, k) => assert(mul(BigInt(k)) === hex, `RFC 9496 A.1, B[${k}]`))
const rejects = (hex) => {
  try {
    pointFromHex(hex)
    return false
  } catch {
    return true
  }
}
RFC9496_INVALID.forEach((hex) => assert(rejects(hex), `RFC 9496 A.2 trebuie refuzat: ${hex}`))

const scalarSamples = [0n, 1n, 2n, 255n, 256n, Q - 1n, fixedScalar('a'), fixedScalar('b')]
const wide = Array.from({ length: 3 }, (_, k) => {
  reseed(`wide-${k}`)
  const bytes = drbgBytes(64)
  reseed(`wide-${k}`)
  return { bytes: bytesToHex(bytes), scalar: scalarToHex(randomScalar()) }
})
const group = {
  description:
    'ristretto255 (RFC 9496): q, generatorul și identitatea; multiplii k·G (cu A.1 din RFC 9496); codificări refuzate (A.2 și altele); scalarii (32 de octeți little-endian, < q) și reducerea a 64 de octeți mod q',
  q: Q.toString(),
  generator: pointToHex(G),
  identity: RFC9496_MULTIPLES[0],
  rfc9496Multiples: RFC9496_MULTIPLES,
  multiples: [16n, 255n, Q - 1n, fixedScalar('point-1'), fixedScalar('point-2')].map((k) => ({ k: k.toString(), point: mul(k) })),
  additions: (() => {
    const a = fixedScalar('add-a')
    const b = fixedScalar('add-b')
    return [{ a: mul(a), b: mul(b), sum: mul((a + b) % Q), difference: mul((((a - b) % Q) + Q) % Q) }]
  })(),
  invalidPoints: [
    ...RFC9496_INVALID.map((hex) => ({ hex, reason: 'RFC 9496, anexa A.2' })),
    { hex: 'E2F2AE0A6ABC4E71A884A961C500515F58E30B6AA582DD8DB6A65945E08D2D76', reason: 'hex cu litere mari' },
    { hex: 'e2f2ae0a6abc4e71a884a961c500515f58e30b6aa582dd8db6a65945e08d2d', reason: '31 de octeți' },
    { hex: 'e2f2ae0a6abc4e71a884a961c500515f58e30b6aa582dd8db6a65945e08d2d7600', reason: '33 de octeți' },
  ].map((x) => (assert(rejects(x.hex), `punct nevalid acceptat: ${x.hex}`), x)),
  scalars: scalarSamples.map((s) => ({ value: s.toString(), hex: scalarToHex(s) })),
  invalidScalars: [
    { hex: le32(Q), reason: 'exact q' },
    { hex: le32(Q + 1n), reason: 'q + 1' },
    { hex: le32(2n ** 256n - 1n), reason: '2²⁵⁶ − 1' },
    { hex: '01', reason: 'un singur octet' },
    { hex: '0A' + '00'.repeat(31), reason: 'hex cu litere mari' },
  ].map((x) => {
    let refused = false
    try {
      scalarFromHex(x.hex)
    } catch {
      refused = true
    }
    assert(refused, `scalar nevalid acceptat: ${x.hex}`)
    return x
  }),
  wideReduction: wide,
}

// ───────────── 2. codificările și hash-urile ─────────────

const jsonSamples = [
  { b: 1, a: [true, false, null], c: { z: 'ultimul', ä: 'non-ASCII', A: 'majusculă' } },
  { text: 'ghilimele " backslash \\ linie nouă \n tab \t control \u0001\u001f DEL \u007f separator \u2028 și ț, ș, 💡', zero: 0, seq: 12 },
  { prezent: 'da', listă: [{ y: 2, x: 1 }, [], {}], v: 1 },
  // ordinea cheilor: comparație pe unități UTF-16 („Z” < „a” < „é” < „𝒜” < „ﬀ”, pentru că 𝒜 e o pereche surogat 0xD835…)
  { ﬀ: 5, '𝒜': 4, é: 3, a: 2, Z: 1 },
]
const encodings = {
  description: 'JSON-ul canonic și hashObject; LP (lengthPrefixed) și hashParts; hashToScalar (Fiat-Shamir); SHA-256 și HMAC',
  canonicalJson: jsonSamples.map((value) => {
    const canonical = canonicalJson(value)
    return { value, canonical, sha256: hashObject(value) }
  }),
  lengthPrefixed: [[], [''], ['evoting/v2/audit-genesis', 'e-1'], ['ab', 'c'], ['a', 'bc'], ['ț', '💡', '']].map((parts) => ({
    parts,
    encoded: bytesToHex(lengthPrefixed(parts)),
    sha256: hashParts(parts),
  })),
  hashToScalar: [
    { domain: 'evoting/v1/trustee-key', parts: ['scrutin', 't1', pointToHex(G)] },
    { domain: 'd', parts: [] },
    // lungimea e în unități UTF-16, nu în octeți: „ț” are lungimea 1, „💡” lungimea 2
    { domain: 'evoting/v1/ballot-01', parts: ['ț', '💡', 'abc|def', ''] },
  ].map(({ domain, parts }) => ({
    domain,
    parts,
    text: [domain, ...parts].map((p) => `${p.length}:${p}`).join('|'),
    scalar: scalarToHex(hashToScalar(domain, parts)),
  })),
  sha256: ['', 'abc', 'evoting'].map((text) => ({ utf8: text, sha256: sha256Hex(text) })),
}

// ───────────── 3. Ed25519 ─────────────

const RFC8032 = [
  {
    name: 'RFC 8032, TEST 1',
    secretKey: '9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60',
    publicKey: 'd75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a',
    message: '',
    signature: 'e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e065224901555fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b',
  },
  {
    name: 'RFC 8032, TEST 2',
    secretKey: '4ccd089b28ff96da9db6c346ec114e0f5b8a319f35aba624da8cf6ed4fb8a6fb',
    publicKey: '3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c',
    message: '72',
    signature: '92a009a9f0d4cab8720e820b5f642540a2b27b5416503f8fb3762223ebdb69da085ac1e43e15996e458f3613d0f11d8c387b2eaeb4302aeeb00d291612bb0c00',
  },
  {
    name: 'RFC 8032, TEST 3',
    secretKey: 'c5aa8df43f9f837bedb7442f31dcb7b166d38535076f094b85ce3a2e0b4458f7',
    publicKey: 'fc51cd8e6218a1a38da47ed00230f0580816ed13ba3303ac5deb911548908025',
    message: 'af82',
    signature: '6291d657deec24024827e69c3abe01a30ce548a284743a445e3680d7db5ac3ac18ff9b538d16f290ae67f760984dc6594a7c15e9716ed28dc027beceea1ec40a',
  },
  {
    name: 'RFC 8032, TEST SHA(abc)',
    secretKey: '833fe62409237b9d62ec77587520911e9a759cec1d19755b7da901b96dca3d42',
    publicKey: 'ec172b93ad5e563bf4932c70e1245034c35467ef2efd4d64ebf819683467e2bf',
    message: 'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f',
    signature: 'dc2a4459e7369633a52b1bf277839a00201009a3efbf3ecb69bea2186c26b58909351fc9ac90b3ecfdfbc7c66431e0303dca179c138ac17ad9bef1177331a704',
  },
]
const { ed25519 } = await import('@noble/curves/ed25519.js')
for (const v of RFC8032) {
  assert(credentialPublicKey(v.secretKey) === v.publicKey, `${v.name}: cheia publică`)
  assert(bytesToHex(ed25519.sign(hexToBytes(v.message), hexToBytes(v.secretKey))) === v.signature, `${v.name}: semnătura`)
}
const edVerify = (pk, msgHex, sig) => {
  try {
    return ed25519.verify(hexToBytes(sig), hexToBytes(msgHex), hexToBytes(pk), { zip215: false })
  } catch {
    return false
  }
}
const L = 2n ** 252n + 27742317777372353535851937790883648493n
const P = 2n ** 255n - 19n
const t1 = RFC8032[0]
const sOf = (sig) =>
  BigInt(
    `0x${Buffer.from(hexToBytes(sig.slice(64)))
      .reverse()
      .toString('hex')}`,
  )
// punctele de ordin mic de pe Edwards25519 (identitatea, ordinul 2 și unul de ordin 8), codificate canonic
const SMALL_ORDER = [
  '0100000000000000000000000000000000000000000000000000000000000000',
  'ecffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff7f',
  'c7176a703d4dd84fba3c0b760d10670f2a2053fa2c39ccc64ec7fd7792ac037a',
]
const credentialSecret = sha256('evoting/test-vectors/credential-sample')
const credentialPub = credentialPublicKey(credentialSecret)
const sampleMessage = utf8Hex('evoting/v1/ballot|' + '00'.repeat(32))
const sampleSignature = bytesToHex(ed25519.sign(hexToBytes(sampleMessage), hexToBytes(credentialSecret)))
// A + T (T de ordin 8): punct valid pe curbă, dar „amestecat” (nu e în subgrupul de ordin prim)
const mixed = (() => {
  const A = ed25519.Point.fromHex(credentialPub)
  const T = ed25519.Point.fromHex(SMALL_ORDER[2])
  return A.add(T).toHex()
})()
const ed25519Vectors = {
  description:
    'Ed25519 (RFC 8032) cu verificarea strictă: R și A codificate canonic (y < p, fără x = 0 cu bitul de semn 1), S < L, A nu e de ordin mic, ecuația cu cofactor [8]([S]B − R − [k]A) = O. Mesajele sunt hex (octeții semnați).',
  valid: [
    ...RFC8032.map(({ name, publicKey, message, signature }) => ({ name, publicKey, message, signature })),
    { name: 'mesaj de buletin', publicKey: credentialPub, message: sampleMessage, signature: sampleSignature },
  ],
  invalid: [
    { name: 'alt mesaj', publicKey: t1.publicKey, message: '00', signature: t1.signature },
    { name: 'S + L (S necanonic)', publicKey: t1.publicKey, message: t1.message, signature: t1.signature.slice(0, 64) + le32(sOf(t1.signature) + L) },
    { name: 'S = L', publicKey: t1.publicKey, message: t1.message, signature: t1.signature.slice(0, 64) + le32(L) },
    { name: 'cheia publică de ordin mic (identitatea)', publicKey: SMALL_ORDER[0], message: t1.message, signature: t1.signature },
    {
      name: 'cheia publică necanonică (y ≥ p)',
      publicKey: le32(P + 1n),
      message: t1.message,
      signature: t1.signature,
    },
    { name: 'R necanonic (y ≥ p)', publicKey: t1.publicKey, message: t1.message, signature: le32(P + 1n) + t1.signature.slice(64) },
    { name: 'semnătura scurtă', publicKey: t1.publicKey, message: t1.message, signature: t1.signature.slice(0, 126) },
    {
      name: 'x = 0 cu bitul de semn 1 (cheia publică)',
      publicKey: '0100000000000000000000000000000000000000000000000000000000000080',
      message: t1.message,
      signature: t1.signature,
    },
  ],
  credentialPubkeys: [
    { publicKey: credentialPub, valid: true, reason: 'cheie obișnuită a·B' },
    ...SMALL_ORDER.map((publicKey) => ({ publicKey, valid: false, reason: 'punct de ordin mic' })),
    { publicKey: mixed, valid: false, reason: 'punct cu componentă de torsiune (A + T, T de ordin 8)' },
    { publicKey: le32(P + 1n), valid: false, reason: 'codificare necanonică' },
    { publicKey: '02' + '00'.repeat(31), valid: false, reason: 'nu e pe curbă' },
  ],
}
for (const v of ed25519Vectors.valid) assert(edVerify(v.publicKey, v.message, v.signature), `Ed25519 valid: ${v.name}`)
for (const v of ed25519Vectors.invalid) assert(!edVerify(v.publicKey, v.message, v.signature), `Ed25519 nevalid: ${v.name}`)
for (const hex of SMALL_ORDER) assert(ed25519.Point.fromHex(hex).isSmallOrder(), `ordin mic: ${hex}`)
assert(!ed25519.Point.fromHex(mixed).isTorsionFree() && !ed25519.Point.fromHex(mixed).isSmallOrder(), 'punctul amestecat')
for (const v of ed25519Vectors.credentialPubkeys) assert(isCredentialPubkey(v.publicKey) === v.valid, `isCredentialPubkey: ${v.reason}`)

// ───────────── 4. ElGamal și dovezile ─────────────

reseed('proofs')
const ELECTION = 'scrutin-vectori'
const x1 = fixedScalar('trustee-x1')
const Y1 = G.multiply(x1)
const yHex = pointToHex(Y1)
const elgamal = [0, 1, 5].map((m, k) => {
  const r = fixedScalar(`elgamal-r-${k}`)
  return { publicKey: yHex, m, r: scalarToHex(r), ciphertext: encrypt(yHex, m, r) }
})
const schnorrContext = [ELECTION, 't1']
const schnorrProof = proveSchnorr(DOMAIN.trusteeKey, schnorrContext, x1, Y1)
assert(verifySchnorr(DOMAIN.trusteeKey, schnorrContext, Y1, schnorrProof), 'Schnorr')
const w = fixedScalar('equal-logs-w')
const H = G.multiply(fixedScalar('equal-logs-h'))
const U = G.multiply(w)
const V = H.multiply(w)
const eqContext = [ELECTION, 't1', '0']
const eqProof = proveEqualLogs(DOMAIN.decryption, eqContext, H, U, V, w)
assert(verifyEqualLogs(DOMAIN.decryption, eqContext, H, U, V, eqProof), 'Chaum-Pedersen')
const zeroOne = [0, 1].map((m) => {
  const r = fixedScalar(`zero-one-r-${m}`)
  const ct = encrypt(yHex, m, r)
  const a = pointFromHex(ct.a)
  const b = pointFromHex(ct.b)
  const context = [ELECTION, yHex, '2', credentialPub, String(m)]
  const proof = proveZeroOne(context, Y1, a, b, m, r)
  assert(verifyZeroOne(context, Y1, a, b, proof), 'disjunctiva 0/1')
  return { context, publicKey: yHex, ciphertext: ct, m, proof }
})
const flip = (hex) => scalarToHex((scalarFromHex(hex) + 1n) % Q)
const proofs = {
  description:
    'ElGamal exponențial și cele trei dovezi (Schnorr, Chaum-Pedersen, disjunctiva 0/1), fiecare cu domeniul, contextul și elementele publice; `invalid` are câte o dovadă cu un scalar schimbat',
  domains: { ...DOMAIN, dkgShare: DKG_DOMAIN.share, dkgComplaint: DKG_DOMAIN.complaint },
  elgamal,
  schnorr: { domain: DOMAIN.trusteeKey, context: schnorrContext, publicKey: yHex, proof: schnorrProof, invalid: { ...schnorrProof, s: flip(schnorrProof.s) } },
  equalLogs: {
    domain: DOMAIN.decryption,
    context: eqContext,
    h: pointToHex(H),
    u: pointToHex(U),
    v: pointToHex(V),
    proof: eqProof,
    invalid: { ...eqProof, c: flip(eqProof.c) },
  },
  zeroOne: zeroOne.map((z) => ({ ...z, invalid: { ...z.proof, s1: flip(z.proof.s1) } })),
}
assert(!verifySchnorr(DOMAIN.trusteeKey, schnorrContext, Y1, proofs.schnorr.invalid), 'Schnorr modificat')
assert(!verifyEqualLogs(DOMAIN.decryption, eqContext, H, U, V, proofs.equalLogs.invalid), 'Chaum-Pedersen modificat')

// ───────────── 5. trustees, buletine, registru, jurnal, mesaje ─────────────

reseed('trustee-key')
const trusteeKey = generateTrusteeKey(ELECTION, 'scrutin-vectori-t1')
const trustee = {
  description: 'Cheia unui trustee (Yᵢ și dovada Schnorr) și angajamentul ei (protocolul 2)',
  electionId: ELECTION,
  trusteeId: trusteeKey.publicKey.trusteeId,
  publicKeyShare: trusteeKey.publicKey.publicKeyShare,
  proof: trusteeKey.publicKey.proof,
  commitmentDomain: KEY_COMMITMENT_DOMAIN,
  commitment: keyCommitment(ELECTION, trusteeKey.publicKey),
  combine: (() => {
    const shares = [1, 2, 3].map((k) => mul(fixedScalar(`share-${k}`)))
    return { shares, publicKey: combinePublicKeys(shares) }
  })(),
}

reseed('ballots')
const ballotParams = { electionId: ELECTION, publicKey: yHex, candidateCount: 3 }
const multiParams = { electionId: ELECTION, publicKey: yHex, candidateCount: 5, contests: [2, 3] }
const voterSecret = sha256('evoting/test-vectors/voter')
const voterPub = credentialPublicKey(voterSecret)
const ballotVector = (params, choice) => {
  const { ballot, secrets } = encryptBallot(params, choice, voterSecret, voterPub)
  assert(verifyBallot(params, ballot).ok, 'buletin')
  const { signature: _s, ...unsigned } = ballot
  return {
    params,
    choice,
    ballot,
    secrets,
    digest: ballotDigest(unsigned),
    signatureMessage: ballotSignatureMessage(ballotDigest(unsigned)),
    ballotHash: ballotHash(ballot),
  }
}
const ballots = {
  description:
    'Buletine complete (un scrutin și două scrutine pe buletin): rezumatul semnat, mesajul semnăturii, hash-ul buletinului și secretele auditului Benaloh (r-urile)',
  single: ballotVector(ballotParams, 1),
  multi: ballotVector(multiParams, [0, 4]),
}

const boardEntries = []
reseed('board')
for (const [k, receivedAt] of ['2026-12-18T09:00:00.000Z', '2026-12-18T09:00:01.250Z'].entries()) {
  const { ballot } = encryptBallot(ballotParams, k, voterSecret, voterPub)
  boardEntries.push(appendEntry(ELECTION, boardEntries.at(-1), ballot, receivedAt))
}
const board = {
  description: 'Registrul: geneza, hash-ul fiecărei intrări (codul de urmărire) și declarația mărcii de timp',
  genesis: [ELECTION, '', 'ț-💡'].map((electionId) => ({ electionId, hash: genesisHash(electionId) })),
  entries: boardEntries.map((e) => ({
    electionId: ELECTION,
    seq: e.seq,
    prevHash: e.prevHash,
    ballotHash: e.ballotHash,
    receivedAt: e.receivedAt,
    hash: computeEntryHash({ electionId: ELECTION, ...e }),
  })),
  timestamp: [
    { electionId: ELECTION, seq: 2, head: boardEntries[1].hash },
    { electionId: ELECTION, seq: 0, head: genesisHash(ELECTION) },
  ].map((x) => ({
    ...x,
    domain: BOARD_TIMESTAMP_DOMAIN,
    statement: bytesToHex(boardTimestampStatement(x.electionId, x.seq, x.head)),
    imprint: boardTimestampImprint(x.electionId, x.seq, x.head),
  })),
}

const auditEntries = []
for (const e of [
  { actor: 'comisie:Administrator', action: 'election.open', payload: '', createdAt: '2026-12-18T08:00:00.000Z' },
  { actor: 'trustee:t1', action: 'trustee.commit', payload: '{"commitment": "ab"}', createdAt: '2026-12-18T08:00:00.000Z' },
  { actor: 'comisie:Șefa comisiei', action: 'election.close', payload: '{"motiv": "ț 💡"}', createdAt: '2026-12-18T18:00:00.123Z' },
]) {
  auditEntries.push(appendAuditEntry(ELECTION, auditEntries.at(-1), e))
}
const auditChain = {
  description: 'Jurnalul de audit cu lanț de hash-uri (protocolul 2); `electionId` "" e lanțul acțiunilor fără scrutin',
  domains: { entry: AUDIT_DOMAIN, genesis: AUDIT_GENESIS_DOMAIN },
  genesis: [ELECTION, ''].map((electionId) => ({ electionId, hash: auditGenesis(electionId || null) })),
  electionId: ELECTION,
  entries: auditEntries,
}
assert(
  auditEntries.every((e) => auditEntryHash(ELECTION, e) === e.hash),
  'jurnalul',
)

const registrarSecret = sha256('evoting/test-vectors/registrar')
const registrarPub = credentialPublicKey(registrarSecret)
const nonce = 'f3a1c2d4e5b6a7980112233445566778'
const messages = {
  description: 'Mesajele semnate cu Ed25519 (textul UTF-8 exact) și pseudonimul CNP',
  registration: {
    registrarPublicKey: registrarPub,
    electionId: ELECTION,
    credentialPubkey: voterPub,
    message: registrationMessage(ELECTION, voterPub),
    signature: signRegistration(registrarSecret, ELECTION, voterPub),
  },
  auth: {
    electionId: ELECTION,
    credentialPubkey: voterPub,
    nonce,
    message: authMessage(ELECTION, voterPub, nonce),
    signature: signMessage(voterSecret, authMessage(ELECTION, voterPub, nonce)),
  },
  cnp: (() => {
    const key = sha256('evoting/test-vectors/cnp-key')
    const cnp = '1960523460011'
    return {
      key,
      cnp,
      electionId: ELECTION,
      domain: CNP_PSEUDONYM_DOMAIN,
      pseudonym: cnpPseudonym(key, ELECTION, cnp),
      protocol1: cnpHmac(key, cnp),
    }
  })(),
}
assert(verifySignature(registrarPub, messages.registration.message, messages.registration.signature), 'semnătura autorității')

// ───────────── 6. t-din-n: DKG, Lagrange, baby-step giant-step ─────────────

reseed('dkg')
const DKG_ELECTION = 'scrutin-dkg'
const dkgKeys = [1, 2, 3].map((k) => generateTrusteeKey(DKG_ELECTION, `${DKG_ELECTION}-t${k}`))
const participants = dkgKeys.map((k, i) => ({ trusteeId: k.keyPair.trusteeId, index: i + 1, publicKeyShare: k.keyPair.publicKeyShare }))
const dealings = dkgKeys.map((k) => dealShares(DKG_ELECTION, k.keyPair, 2, participants))
const thresholdKeys = dkgKeys.map((k) => thresholdKey(DKG_ELECTION, k.keyPair, participants, dealings))
// contestația lui t2 împotriva lui t1 (cheia comună dezvăluită, cu dovadă); aici nefondată, partea e corectă
const complaint = makeComplaint(DKG_ELECTION, dkgKeys[1].keyPair, participants[0])
const verdict = checkComplaint(DKG_ELECTION, participants[1], participants[0], dealings[0], complaint)
assert(!verdict.justified, 'contestația trebuie să fie nefondată')
// o împărțire stricată: partea pentru t2 schimbată, deci contestația lui t2 e întemeiată
const badDealing = clone(dealings[0])
badDealing.shares[1].value = flip(badDealing.shares[1].value)
const badVerdict = checkComplaint(DKG_ELECTION, participants[1], participants[0], badDealing, complaint)
assert(badVerdict.justified, 'contestația trebuie să fie întemeiată')
const masks = participants.map((to) => {
  const sharedKey = pointToHex(pointFromHex(to.publicKeyShare).multiply(scalarFromHex(dkgKeys[0].keyPair.secretKey)))
  return {
    from: participants[0].trusteeId,
    to: to.trusteeId,
    sharedKey,
    mask: scalarToHex(hashToScalar(DKG_DOMAIN.share, [DKG_ELECTION, participants[0].trusteeId, to.trusteeId, sharedKey])),
  }
})
const dkg = {
  description:
    'Generarea distribuită a cheii t-din-n (Pedersen cu angajamente Feldman): participanții, împărțirile publicate, măștile primului dealer (cu cheia comună xᵢYⱼ), cheile de verificare Y′ⱼ și o contestație (nefondată pe împărțirea corectă, întemeiată pe una cu o parte schimbată)',
  electionId: DKG_ELECTION,
  threshold: 2,
  participants,
  dealings,
  masks,
  verificationKeys: participants.map((p) => ({ trusteeId: p.trusteeId, index: p.index, verificationKey: verificationKey(dealings, p.index) })),
  complaint: {
    complainer: participants[1].trusteeId,
    dealer: participants[0].trusteeId,
    complaint,
    justified: false,
    corruptedDealing: badDealing,
    justifiedOnCorrupted: true,
  },
}
thresholdKeys.forEach((k, i) => assert(k.verificationKey === dkg.verificationKeys[i].verificationKey, 'cheia de verificare'))
const lagrange = [
  [1, 2],
  [1, 3],
  [2, 3],
  [1, 2, 3],
  [5, 2, 9],
].map((indices) => ({ indices, coefficients: lagrangeCoefficients(indices).map(scalarToHex) }))
const bsgs = [0, 1, 7, 100, 1000, 1001].map((t) => ({
  target: pointToHex(crypto.encodeSmall(t)),
  max: 1000,
  result: babyStepGiantStep(crypto.encodeSmall(t), 1000),
}))
bsgs.forEach((b, k) => assert(b.result === [0, 1, 7, 100, 1000, null][k], `baby-step giant-step ${k}`))

// ───────────── 7. fișierul de cheie al trustee-ului (v3) ─────────────

reseed('keyfile')
const keyFilePassword = 'parolă de test ț💡'
const keyFile = await sealKeyFile(
  {
    keyPair: trusteeKey.keyPair,
    keyProof: trusteeKey.publicKey.proof,
    api: 'http://127.0.0.1:3000',
    token: 'tt_vectori',
    createdAt: '2026-12-18T08:00:00.000Z',
  },
  keyFilePassword,
)
const opened = await openKeyFile(keyFile, keyFilePassword)
assert(opened.secret.secretKey === trusteeKey.keyPair.secretKey, 'fișierul de cheie')
const { ciphertext: _c, tag: _t, ...encParams } = keyFile.encrypted
const {
  format,
  version,
  role,
  electionId: kfElection,
  trusteeId: kfTrustee,
  publicKeyShare: kfShare,
  keyProof: kfProof,
  keyCommitment: kfCommitment,
  api: kfApi,
  createdAt: kfCreated,
} = keyFile
const kfMeta = {
  format,
  version,
  role,
  electionId: kfElection,
  trusteeId: kfTrustee,
  publicKeyShare: kfShare,
  keyProof: kfProof,
  keyCommitment: kfCommitment,
  api: kfApi,
  createdAt: kfCreated,
}
const keyFileVector = {
  description:
    'Fișierul de cheie v3 (AES-256-GCM, cheia din parolă prin scrypt N = 2¹⁵, r = 8, p = 1, parola normalizată NFKC); AAD = UTF-8(JSON canonic al metadatelor, cu parametrii criptării sub „encryption”)',
  password: keyFilePassword,
  file: keyFile,
  aad: canonicalJson({ ...kfMeta, encryption: encParams }),
  secret: { secretKey: trusteeKey.keyPair.secretKey, token: 'tt_vectori' },
}
assert(new TextDecoder().decode(keyFileAad(kfMeta, encParams)) === keyFileVector.aad, 'AAD-ul fișierului de cheie')

// ───────────── 8. marca de timp RFC 3161 (un răspuns real al FreeTSA) ─────────────

const tsr = readFileSync(join(root, 'packages', 'api', 'test', 'fixtures', 'freetsa-response.tsr'))
const freetsaToken = parseTimestampResponse(new Uint8Array(tsr))
const freetsaParsed = parseTimestampToken(freetsaToken)
const freetsaStatement = 'evoting-test-imprint'
const rfc3161 = {
  description:
    'Un TimeStampToken real de la FreeTSA (CMS SignedData cu TSTInfo), peste SHA-256 al declarației de mai jos; rădăcina de încredere e packages/api/src/timestamp/freetsa-root.pem',
  root: 'packages/api/src/timestamp/freetsa-root.pem',
  statement: utf8Hex(freetsaStatement),
  imprint: sha256(freetsaStatement),
  genTime: freetsaParsed.genTime.toISOString(),
  token: bytesToBase64(freetsaToken),
  valid: true,
  otherStatement: utf8Hex('alt registru'),
}
assert(rfc3161.imprint === freetsaParsed.imprint, 'amprenta FreeTSA')
{
  const c = await verifyTimestampToken(rfc3161.token, new TextEncoder().encode(freetsaStatement))
  assert(c.ok, 'marca FreeTSA: ' + c.problems.join('; '))
}
// o marcă a autorității de test (packages/api/src/timestamp/test-tsa.ts): ECDSA P-256, iar eContent e un OCTET STRING
// construit (BER, cum îl scrie pkijs); un verificator trebuie să accepte și această formă (CMS e BER, RFC 5652)
const testTsaStatement = 'evoting-test-tsa-ber'
const testTsaToken = parseTimestampResponse(new Uint8Array(readFileSync(join(root, 'packages', 'api', 'test', 'fixtures', 'test-tsa-response.tsr'))))
const testTsaRoot = readFileSync(join(root, 'packages', 'api', 'test', 'fixtures', 'test-tsa-root.pem'), 'utf8')
rfc3161.testTsa = {
  description: 'Marca autorității de test (ECDSA P-256, eContent ca OCTET STRING construit, BER); rădăcina e fișierul de mai jos',
  root: 'packages/api/test/fixtures/test-tsa-root.pem',
  statement: utf8Hex(testTsaStatement),
  imprint: sha256(testTsaStatement),
  genTime: parseTimestampToken(testTsaToken).genTime.toISOString(),
  token: bytesToBase64(testTsaToken),
  valid: true,
}
assert((await verifyTimestampToken(rfc3161.testTsa.token, new TextEncoder().encode(testTsaStatement), [testTsaRoot])).ok, 'marca autorității de test')

// ───────────── 9. scrutine complete și variante modificate ─────────────

const timestampVerifier = createTimestampVerifier([FREETSA_ROOT_PEM])

/** Un scrutin complet, construit cu aceleași funcții ca serverul și aplicația. */
function buildElection({ id, title, contests, trustees: trusteeCount, threshold = null, allowRevote = false, votes, decryptors }) {
  reseed(`election-${id}`)
  const at = (minutes) => new Date(Date.UTC(2026, 11, 18, 8, 0, 0) + minutes * 60_000).toISOString()
  const candidates = []
  contests.forEach((c, k) =>
    c.candidates.forEach((name) => candidates.push({ id: `${id}-c${candidates.length + 1}`, position: candidates.length, name, contest: k })),
  )
  const sizes = contests.map((c) => c.candidates.length)
  const keys = Array.from({ length: trusteeCount }, (_, k) => generateTrusteeKey(id, `${id}-t${k + 1}`))
  const log = []
  let minute = 0
  const audit = (actor, action, payload) =>
    log.push(appendAuditEntry(id, log.at(-1), { actor, action, payload: payload === undefined ? '' : JSON.stringify(payload), createdAt: at(minute++ / 10) }))
  audit('comisie:Administrator', 'election.create', { title })
  for (const k of keys) audit(`trustee:${k.keyPair.trusteeId}`, 'trustee.commit', { commitment: keyCommitment(id, k.publicKey) })
  for (const k of keys) audit(`trustee:${k.keyPair.trusteeId}`, 'trustee.key', { publicKeyShare: k.keyPair.publicKeyShare })
  const publicKey = combinePublicKeys(keys.map((k) => k.keyPair.publicKeyShare))
  const participantsOf = keys.map((k, i) => ({ trusteeId: k.keyPair.trusteeId, index: i + 1, publicKeyShare: k.keyPair.publicKeyShare }))
  let dealingList = null
  let shares = null
  if (threshold !== null) {
    dealingList = keys.map((k) => dealShares(id, k.keyPair, threshold, participantsOf))
    for (const d of dealingList) audit(`trustee:${d.trusteeId}`, 'trustee.dealing', { commitments: d.commitments.length })
    shares = keys.map((k) => thresholdKey(id, k.keyPair, participantsOf, dealingList))
    for (const k of keys) audit(`trustee:${k.keyPair.trusteeId}`, 'trustee.confirm', { ok: true })
  }
  audit('comisie:Administrator', 'election.open')
  const registrar = sha256(`evoting/test-vectors/${id}/registrar`)
  const voterKeys = new Map()
  const registrations = []
  const params = { electionId: id, publicKey, candidateCount: candidates.length, ...(sizes.length > 1 ? { contests: sizes } : {}) }
  const boardList = []
  votes.forEach(({ voter, choice }, k) => {
    if (!voterKeys.has(voter)) {
      const secretKey = sha256(`evoting/test-vectors/${id}/voter/${voter}`)
      const credentialPubkey = credentialPublicKey(secretKey)
      voterKeys.set(voter, { secretKey, credentialPubkey })
      registrations.push({ credentialPubkey, registrarSignature: signRegistration(registrar, id, credentialPubkey) })
    }
    const v = voterKeys.get(voter)
    const { ballot } = encryptBallot(params, choice, v.secretKey, v.credentialPubkey)
    boardList.push(appendEntry(id, boardList.at(-1), ballot, at(60 + k * 7 + 0.5)))
  })
  audit('comisie:Administrator', 'election.close')
  const counted = countedEntries(boardList, allowRevote)
  const aggregate = computeAggregate(candidates.length, counted)
  const who = decryptors ?? keys.map((_, k) => k)
  const partials = who.map((k) =>
    threshold === null
      ? partialDecrypt(keys[k].keyPair, aggregate)
      : partialDecrypt({ ...keys[k].keyPair, secretKey: shares[k].secretKey, publicKeyShare: shares[k].verificationKey }, aggregate),
  )
  for (const k of who) audit(`trustee:${keys[k].keyPair.trusteeId}`, 'tally.partial')
  const coefficients = threshold === null ? undefined : lagrangeCoefficients(who.map((k) => k + 1))
  const totals = combinePartialDecryptions(aggregate, partials, counted.length, coefficients)
  audit('comisie:Administrator', 'tally.result', { totalBallots: counted.length })
  return {
    election: {
      id,
      title,
      status: 'tallied',
      protocolVersion: 2,
      opensAt: at(30),
      closesAt: at(600),
      publicKey,
      contests: contests.map((c, k) => ({ position: k, title: c.title })),
      candidates,
      trustees: keys.map((k, i) => ({
        id: k.keyPair.trusteeId,
        name: `Trustee ${i + 1}`,
        publicKeyShare: k.keyPair.publicKeyShare,
        keyProof: k.publicKey.proof,
        keyCommitment: keyCommitment(id, k.publicKey),
        dkg: dealingList ? { commitments: dealingList[i].commitments, shares: dealingList[i].shares } : null,
        dkgConfirmed: threshold !== null,
      })),
      threshold,
      allowRevote,
      registrarPublicKey: credentialPublicKey(registrar),
    },
    registrations,
    board: boardList,
    tally: { aggregate, partials },
    result: { counts: candidates.map((c, j) => ({ candidateId: c.id, votes: totals[j] })), totalBallots: counted.length },
    auditLog: log,
    timestamp: null,
  }
}

/** Reface hash-urile registrului după o modificare (ca doar pasul vizat să pice, nu și lanțul). */
function rechain(bundle) {
  const id = bundle.election.id
  let prev = genesisHash(id)
  bundle.board.forEach((e, k) => {
    e.seq = k + 1
    e.prevHash = prev
    e.ballotHash = ballotHash(entryToBallot(id, e))
    e.hash = computeEntryHash({ electionId: id, seq: e.seq, prevHash: prev, ballotHash: e.ballotHash, receivedAt: e.receivedAt })
    prev = e.hash
  })
  return bundle
}

/** Reface lanțul jurnalului după o modificare. */
function rechainAudit(bundle) {
  const id = bundle.election.id
  const log = []
  for (const e of bundle.auditLog) log.push(appendAuditEntry(id, log.at(-1), { actor: e.actor, action: e.action, payload: e.payload, createdAt: e.createdAt }))
  bundle.auditLog = log
  return bundle
}

/** Diferența dintre două pachete, ca listă de înlocuiri (calea, ca listă de chei și indici, și noua valoare). */
function diff(a, b, path = [], out = []) {
  if (JSON.stringify(a) === JSON.stringify(b)) return out
  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) {
    a.forEach((x, k) => diff(x, b[k], [...path, k], out))
  } else if (isObj(a) && isObj(b)) {
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (!(key in b)) out.push({ path: [...path, key], remove: true })
      else diff(a[key], b[key], [...path, key], out)
    }
  } else out.push({ path, value: b })
  return out
}

async function expectation(bundle) {
  const report = await verifyElection(bundle, { timestamp: timestampVerifier })
  return { ok: report.ok, head: report.head, ballots: report.ballots, steps: Object.fromEntries(report.steps.map((s) => [s.id, s.status])) }
}

const bases = {
  'doua-scrutine-revot': buildElection({
    id: 'vectori-a',
    title: 'Consiliul și Senatul (vectori de test)',
    contests: [
      { title: 'Consiliul', candidates: ['Ana', 'Bogdan', 'Vot alb'] },
      { title: 'Senatul', candidates: ['Corina', 'Dan'] },
    ],
    trustees: 2,
    allowRevote: true,
    votes: [
      { voter: 1, choice: [0, 3] },
      { voter: 2, choice: [1, 4] },
      { voter: 3, choice: [2, 3] },
      { voter: 1, choice: [1, 4] },
      { voter: 4, choice: [0, 3] },
    ],
  }),
  'prag-2-din-3': buildElection({
    id: 'vectori-b',
    title: 'Prag 2 din 3 (vectori de test)',
    contests: [{ title: 'Decanul', candidates: ['Elena', 'Florin', 'Gabriela'] }],
    trustees: 3,
    threshold: 2,
    votes: [
      { voter: 1, choice: 0 },
      { voter: 2, choice: 2 },
      { voter: 3, choice: 2 },
      { voter: 4, choice: 1 },
    ],
    decryptors: [0, 2],
  }),
}

const freetsaStamp = (bundle, seq, head) => ({
  boardSeq: seq,
  boardHead: head,
  tsaUrl: 'https://freetsa.org/tsr',
  token: rfc3161.token,
  genTime: rfc3161.genTime,
})
const otherPoint = mul(fixedScalar('alt-punct'))

/** Variantele: fiecare schimbă ceva în pachet; rezultatul așteptat vine din verificatorul public. */
const variants = [
  [
    'doua-scrutine-revot',
    'criptotext-schimbat',
    'Un criptotext din buletinul #2 înlocuit, fără refacerea hash-urilor',
    (b) => (b.board[1].ciphertexts[0].b = otherPoint),
  ],
  [
    'doua-scrutine-revot',
    'criptotext-schimbat-lant-refacut',
    'Același criptotext înlocuit, cu lanțul refăcut: pică semnătura și dovezile, nu lanțul',
    (b) => {
      b.board[1].ciphertexts[0].b = otherPoint
      rechain(b)
    },
  ],
  [
    'doua-scrutine-revot',
    'ordinea-schimbata',
    'Buletinele #1 și #2 schimbate între ele',
    (b) => {
      ;[b.board[0], b.board[1]] = [b.board[1], b.board[0]]
    },
  ],
  [
    'doua-scrutine-revot',
    'buletin-vechi-repus',
    'Primul buletin al alegătorului 1 pus din nou la sfârșit (revot reluat), cu lanțul refăcut',
    (b) => {
      b.board.push({ ...clone(b.board[0]), receivedAt: '2026-12-18T09:50:00.000Z' })
      rechain(b)
    },
  ],
  [
    'doua-scrutine-revot',
    'in-afara-intervalului',
    'Ultimul buletin primit după închiderea votului (lanțul refăcut)',
    (b) => {
      b.board.at(-1).receivedAt = '2026-12-18T19:00:00.000Z'
      rechain(b)
    },
  ],
  [
    'doua-scrutine-revot',
    'semnatura-schimbata',
    'Semnătura buletinului #1 schimbată (lanțul refăcut)',
    (b) => {
      b.board[0].signature = b.board[1].signature
      rechain(b)
    },
  ],
  [
    'doua-scrutine-revot',
    'rezultat-fals',
    'Un vot mutat de la o opțiune la alta în rezultatul publicat',
    (b) => ((b.result.counts[0].votes += 1), (b.result.counts[1].votes -= 1)),
  ],
  ['doua-scrutine-revot', 'total-fals', 'Numărul total de buletine publicat greșit', (b) => (b.result.totalBallots += 1)],
  ['doua-scrutine-revot', 'agregat-schimbat', 'Agregatul publicat al primei opțiuni înlocuit', (b) => (b.tally.aggregate[0] = b.tally.aggregate[1])],
  ['doua-scrutine-revot', 'decriptare-falsa', 'O decriptare parțială înlocuită (dovada nu mai trece)', (b) => (b.tally.partials[0].shares[0] = otherPoint)],
  ['doua-scrutine-revot', 'cheie-scrutin-falsa', 'Cheia scrutinului publicată nu e suma cheilor trustees', (b) => (b.election.publicKey = otherPoint)],
  [
    'doua-scrutine-revot',
    'dovada-cheii-falsa',
    'Dovada Schnorr a primului trustee schimbată',
    (b) => (b.election.trustees[0].keyProof.s = flip(b.election.trustees[0].keyProof.s)),
  ],
  [
    'doua-scrutine-revot',
    'angajament-gresit',
    'Angajamentul primului trustee nu corespunde cheii',
    (b) => (b.election.trustees[0].keyCommitment = sha256('alt angajament')),
  ],
  [
    'doua-scrutine-revot',
    'inregistrare-nesemnata',
    'Semnătura autorității pe prima înregistrare e a altui credential',
    (b) => (b.registrations[0].registrarSignature = b.registrations[1].registrarSignature),
  ],
  [
    'doua-scrutine-revot',
    'credential-neinregistrat',
    'Prima înregistrare lipsește din lista publică',
    (b) => {
      b.registrations.shift()
    },
  ],
  ['doua-scrutine-revot', 'jurnal-modificat', 'Detaliile unei intrări din jurnal schimbate', (b) => (b.auditLog[2].payload = '{"publicKeyShare": "altceva"}')],
  ['doua-scrutine-revot', 'fara-jurnal', 'Protocolul 2 fără jurnalul de audit', (b) => (b.auditLog = null)],
  [
    'doua-scrutine-revot',
    'cheie-inainte-de-angajamente',
    'O cheie dezvăluită în jurnal înaintea ultimului angajament (lanțul jurnalului refăcut)',
    (b) => {
      ;[b.auditLog[2], b.auditLog[3]] = [b.auditLog[3], b.auditLog[2]]
      rechainAudit(b)
    },
  ],
  [
    'doua-scrutine-revot',
    'marca-alt-registru',
    'Marca de timp pentru alt hash decât al ultimei intrări',
    (b) => (b.timestamp = freetsaStamp(b, b.board.length, '00'.repeat(32))),
  ],
  [
    'doua-scrutine-revot',
    'marca-incompleta',
    'Marca de timp acoperă mai puține buletine decât registrul de la închidere',
    (b) => (b.timestamp = freetsaStamp(b, 1, b.board[0].hash)),
  ],
  [
    'doua-scrutine-revot',
    'marca-alta-amprenta',
    'Marca se referă corect la registru, dar autoritatea (FreeTSA) a semnat altă amprentă',
    (b) => (b.timestamp = freetsaStamp(b, b.board.length, b.board.at(-1).hash)),
  ],
  [
    'doua-scrutine-revot',
    'anulat',
    'Scrutin anulat: fără agregat, decriptare și rezultat',
    (b) => ((b.election.status = 'cancelled'), (b.tally = null), (b.result = null)),
  ],
  [
    'doua-scrutine-revot',
    'vot-deschis',
    'Votul încă deschis: doar registrul',
    (b) => ((b.election.status = 'open'), (b.tally = { aggregate: null, partials: [] }), (b.result = null)),
  ],
  [
    'doua-scrutine-revot',
    'protocolul-1',
    'Scrutin de dinainte de 1.0 (protocolul 1): fără angajamente și fără jurnal cu lanț',
    (b) => {
      b.election.protocolVersion = 1
      for (const t of b.election.trustees) t.keyCommitment = null
      b.auditLog = null
    },
  ],
  [
    'doua-scrutine-revot',
    'in-configurare-cheie-lipsa',
    'Scrutin în configurare: un trustee nu și-a trimis încă cheia (pasul cheilor e sărit, nu picat)',
    (b) => {
      b.election.status = 'draft'
      b.election.publicKey = null
      b.election.trustees[1].publicKeyShare = null
      b.election.trustees[1].keyProof = null
      b.board = []
      b.registrations = []
      b.tally = null
      b.result = null
    },
  ],
  [
    'prag-2-din-3',
    'in-configurare-dkg-neterminat',
    'Scrutin t-din-n în configurare: cheile sunt trimise, dar împărțirile și confirmările nu (pasul cheilor e sărit)',
    (b) => {
      b.election.status = 'draft'
      for (const t of b.election.trustees) {
        t.dkg = null
        t.dkgConfirmed = false
      }
      b.board = []
      b.registrations = []
      b.tally = null
      b.result = null
    },
  ],
  ['prag-2-din-3', 'prag-neatins', 'O singură decriptare parțială, pragul cere două', (b) => b.tally.partials.pop()],
  ['prag-2-din-3', 'impartire-lipsa', 'Împărțirea celui de-al doilea trustee lipsește', (b) => (b.election.trustees[1].dkg = null)],
  ['prag-2-din-3', 'neconfirmat', 'Al treilea trustee nu a confirmat părțile primite', (b) => (b.election.trustees[2].dkgConfirmed = false)],
  [
    'prag-2-din-3',
    'decriptare-cu-cheia-gresita',
    'Decriptarea parțială a lui t3 făcută cu xᵢ, nu cu x′ⱼ',
    (b) => {
      const keys = []
      reseed('election-vectori-b')
      for (let k = 1; k <= 3; k++) keys.push(generateTrusteeKey('vectori-b', `vectori-b-t${k}`))
      b.tally.partials[1] = partialDecrypt(keys[2].keyPair, b.tally.aggregate)
    },
  ],
]

const elections = []
for (const [name, bundle] of Object.entries(bases)) {
  const expected = await expectation(bundle)
  assert(expected.ok, `scrutinul de bază ${name} trebuie să treacă: ${JSON.stringify(expected.steps)}`)
  elections.push({ name, description: bundle.election.title, bundle, expected })
}
const variantVectors = []
for (const [base, name, description, change] of variants) {
  const bundle = clone(bases[base])
  change(bundle)
  const expected = await expectation(bundle)
  variantVectors.push({ name, base, description, changes: diff(bases[base], bundle), expected })
}
const mustFail = variantVectors.filter(
  (v) => !['anulat', 'vot-deschis', 'protocolul-1', 'in-configurare-cheie-lipsa', 'in-configurare-dkg-neterminat'].includes(v.name),
)
for (const v of mustFail) assert(!v.expected.ok, `varianta ${v.name} trebuie să pice`)
for (const name of ['in-configurare-cheie-lipsa', 'in-configurare-dkg-neterminat']) {
  const v = variantVectors.find((x) => x.name === name)
  assert(v.expected.ok && v.expected.steps.keys === 'skipped', `varianta ${name}: cheile sărite, verificarea trece`)
}

const vectors = {
  format: 'evoting-test-vectors',
  version: 1,
  protocolVersion: 2,
  generatedBy: 'scripts/test-vectors.mjs',
  specification: 'docs/SPECIFICATIE.md',
  notes: [
    'Toate valorile hex sunt cu litere mici. Scalarii: 32 de octeți little-endian; punctele: codificarea ristretto255.',
    'Aleatorul celor care produc date (dovezi, criptare, fișierul de cheie) e determinist doar aici; un verificator nu are nevoie de el.',
    'La variante, `changes` se aplică în ordine pe o copie a pachetului de bază: `path` e lista de chei și indici, `value` noua valoare, `remove` ștergerea cheii.',
    '`expected.steps` e starea fiecărui pas al verificatorului public (ok, fail, skipped), cu rădăcina FreeTSA ca autoritate de timp de încredere.',
  ],
  group,
  encodings,
  ed25519: ed25519Vectors,
  proofs,
  trustee,
  ballots,
  board,
  auditChain,
  messages,
  dkg,
  lagrange,
  babyStepGiantStep: bsgs,
  keyFile: keyFileVector,
  rfc3161,
  elections,
  variants: variantVectors,
}

const text = `${JSON.stringify(vectors, null, 2)}\n`
if (process.argv.includes('--check')) {
  let current = ''
  try {
    current = readFileSync(OUTPUT, 'utf8').replace(/\r\n/g, '\n')
  } catch {
    // lipsește: diferă
  }
  if (current !== text) {
    console.error('docs/test-vectors.json nu corespunde implementării: rulează `node scripts/test-vectors.mjs` și pune fișierul în commit.')
    process.exit(1)
  }
  console.log(`docs/test-vectors.json e la zi (${elections.length} scrutine, ${variantVectors.length} variante).`)
} else {
  writeFileSync(OUTPUT, text)
  console.log(`Am scris docs/test-vectors.json (${(text.length / 1024).toFixed(0)} KiB, ${elections.length} scrutine, ${variantVectors.length} variante).`)
}
