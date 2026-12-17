// Fișierul cu cheia secretă a unui trustee, versiunea 3 (protocolul 2), același în CLI și în panoul comisiei.
//
// Cheia secretă xᵢ (și, opțional, token-ul trustee-ului) se criptează cu AES-256-GCM, cu cheia derivată din
// parolă prin scrypt (N = 2¹⁵, r = 8, p = 1, sare aleatoare). Toate celelalte câmpuri ale fișierului (formatul,
// versiunea, rolul, scrutinul, trustee-ul, Yᵢ, dovada, angajamentul, serverul, data și parametrii criptării) intră
// în criptare ca date asociate autentificate (AAD): orice schimbare în ele face decriptarea să pice (constatarea A5
// din docs/AUDIT-CRIPTOGRAFIC.md). AAD = UTF-8(JSON canonic al acestor câmpuri), fără `ciphertext` și `tag`.
//
// Merge oriunde există WebCrypto (Node 20+, browsere); scrypt vine din @noble/hashes. Fișierele versiunii 2 (CLI-ul
// de dinainte de 1.0: fără AAD) se citesc în continuare.

import { scryptAsync } from '@noble/hashes/scrypt.js'
import { canonicalJson, keyCommitment, type ChaumPedersenProof, type TrusteeKeyPair } from '@evoting/crypto'
import { base64ToBytes, bytesToBase64 } from '../identity/dg1.js'

export const KEY_FILE_FORMAT = 'evoting-trustee-key'
export const KEY_BUNDLE_FORMAT = 'evoting-trustee-key-bundle'

const SCRYPT = { N: 2 ** 15, r: 8, p: 1 }

/** Ce e public în fișier (și intră în AAD). */
export interface KeyFileMeta {
  format: typeof KEY_FILE_FORMAT
  version: 3
  role: 'trustee'
  electionId: string
  trusteeId: string
  publicKeyShare: string
  /** Dovada Schnorr a cheii, trimisă la dezvăluire (protocolul 2: aceeași din angajament). */
  keyProof: ChaumPedersenProof
  keyCommitment: string
  /** Serverul folosit la generare, ca celelalte comenzi să nu-l mai ceară. */
  api: string
  createdAt: string
}

/** Ce e secret: cheia xᵢ și, la ceremonia automată, token-ul trustee-ului (trebuie la decriptare). */
export interface KeyFileSecret {
  secretKey: string
  token?: string
}

export interface EncryptedSecret {
  kdf: 'scrypt'
  salt: string
  N: number
  r: number
  p: number
  cipher: 'aes-256-gcm'
  iv: string
  ciphertext: string
  tag: string
}

/** Fișierul pe disc: secretul fie criptat (`encrypted`), fie în clar (`secret`, doar fără parolă). */
export interface KeyFileV3 extends KeyFileMeta {
  encrypted?: EncryptedSecret
  secret?: KeyFileSecret
}

/** Formatul CLI-ului de dinainte de 1.0 (fără AAD). */
export interface KeyFileV2 {
  version: 2
  trusteeId: string
  electionId: string
  publicKeyShare: string
  api: string
  createdAt: string
  secretKey?: string
  encrypted?: Omit<EncryptedSecret, never>
}

export type StoredKeyFile = KeyFileV3 | KeyFileV2

/** Pachetul ceremoniei automate (panoul comisiei): fișierele de cheie ale tuturor trustees unui scrutin. */
export interface TrusteeKeyBundle {
  format: typeof KEY_BUNDLE_FORMAT
  version: 1
  electionId: string
  electionTitle: string
  api: string
  createdAt: string
  keys: KeyFileV3[]
}

export interface OpenedKeyFile {
  meta: Omit<KeyFileMeta, 'keyProof' | 'keyCommitment'> & Partial<Pick<KeyFileMeta, 'keyProof' | 'keyCommitment'>>
  secret: KeyFileSecret
  keyPair: TrusteeKeyPair
  /** 2 = fișier vechi, fără AAD. */
  version: 2 | 3
}

const subtle = () => {
  const s = globalThis.crypto?.subtle
  if (!s) throw new Error('Criptarea fișierului de cheie are nevoie de WebCrypto (Node 20+ sau un browser)')
  return s
}

const randomBytes = (n: number) => globalThis.crypto.getRandomValues(new Uint8Array(n))
const utf8 = (s: string) => new TextEncoder().encode(s)

function metaOf(file: KeyFileV3): KeyFileMeta {
  const { format, version, role, electionId, trusteeId, publicKeyShare, keyProof, keyCommitment: commitment, api, createdAt } = file
  return { format, version, role, electionId, trusteeId, publicKeyShare, keyProof, keyCommitment: commitment, api, createdAt }
}

/** Datele asociate autentificate: metadatele fișierului și parametrii criptării, ca JSON canonic. */
export function keyFileAad(meta: KeyFileMeta, enc: Omit<EncryptedSecret, 'ciphertext' | 'tag'>): Uint8Array {
  const { kdf, salt, N, r, p, cipher, iv } = enc
  return utf8(canonicalJson({ ...meta, encryption: { kdf, salt, N, r, p, cipher, iv } }))
}

async function deriveKey(password: string, salt: Uint8Array, params: { N: number; r: number; p: number }) {
  const raw = await scryptAsync(password.normalize('NFKC'), salt, { ...params, dkLen: 32, maxmem: 64 * 1024 * 1024 })
  return subtle().importKey('raw', raw as Uint8Array<ArrayBuffer>, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])
}

/** Fișierul de cheie, versiunea 3. Cu parolă, secretul e criptat (AES-256-GCM, cu metadatele ca AAD). */
export async function sealKeyFile(
  input: { keyPair: TrusteeKeyPair; keyProof: ChaumPedersenProof; api: string; token?: string; createdAt?: string },
  password?: string,
): Promise<KeyFileV3> {
  const { keyPair, keyProof } = input
  const meta: KeyFileMeta = {
    format: KEY_FILE_FORMAT,
    version: 3,
    role: 'trustee',
    electionId: keyPair.electionId,
    trusteeId: keyPair.trusteeId,
    publicKeyShare: keyPair.publicKeyShare,
    keyProof,
    keyCommitment: keyCommitment(keyPair.electionId, { trusteeId: keyPair.trusteeId, publicKeyShare: keyPair.publicKeyShare, proof: keyProof }),
    api: input.api,
    createdAt: input.createdAt ?? new Date().toISOString(),
  }
  const secret: KeyFileSecret = { secretKey: keyPair.secretKey, ...(input.token ? { token: input.token } : {}) }
  if (!password) return { ...meta, secret }
  const salt = randomBytes(16)
  const iv = randomBytes(12)
  const params = { kdf: 'scrypt' as const, salt: bytesToBase64(salt), ...SCRYPT, cipher: 'aes-256-gcm' as const, iv: bytesToBase64(iv) }
  const key = await deriveKey(password, salt, SCRYPT)
  const sealed = new Uint8Array(
    await subtle().encrypt(
      { name: 'AES-GCM', iv, additionalData: keyFileAad(meta, params) as Uint8Array<ArrayBuffer>, tagLength: 128 },
      key,
      utf8(canonicalJson(secret)),
    ),
  )
  // WebCrypto întoarce criptotextul urmat de tag (16 octeți); în fișier stau separat, ca în formatul vechi
  return {
    ...meta,
    encrypted: { ...params, ciphertext: bytesToBase64(sealed.slice(0, -16)), tag: bytesToBase64(sealed.slice(-16)) },
  }
}

async function openEncrypted(enc: EncryptedSecret, password: string, aad?: Uint8Array): Promise<Uint8Array> {
  if (enc.kdf !== 'scrypt' || enc.cipher !== 'aes-256-gcm') throw new Error('fișierul de cheie folosește o criptare necunoscută')
  const key = await deriveKey(password, base64ToBytes(enc.salt), enc)
  const data = new Uint8Array([...base64ToBytes(enc.ciphertext), ...base64ToBytes(enc.tag)])
  try {
    const plain = await subtle().decrypt(
      {
        name: 'AES-GCM',
        iv: base64ToBytes(enc.iv) as Uint8Array<ArrayBuffer>,
        tagLength: 128,
        ...(aad ? { additionalData: aad as Uint8Array<ArrayBuffer> } : {}),
      },
      key,
      data,
    )
    return new Uint8Array(plain)
  } catch {
    throw new Error('parola e greșită sau fișierul de cheie a fost modificat')
  }
}

export const isKeyFileEncrypted = (file: StoredKeyFile) => !!file.encrypted && !(file as KeyFileV2).secretKey && !(file as KeyFileV3).secret

/** Deschide un fișier de cheie (versiunea 3 sau 2); pentru unul criptat cere parola. */
export async function openKeyFile(file: StoredKeyFile, password?: string): Promise<OpenedKeyFile> {
  if (file?.version === 3 && (file as KeyFileV3).format === KEY_FILE_FORMAT) {
    const v3 = file as KeyFileV3
    const meta = metaOf(v3)
    let secret: KeyFileSecret
    if (v3.encrypted) {
      if (!password) throw new Error('fișierul de cheie e criptat: trebuie parola')
      const { ciphertext: _c, tag: _t, ...params } = v3.encrypted
      secret = JSON.parse(new TextDecoder().decode(await openEncrypted(v3.encrypted, password, keyFileAad(meta, params)))) as KeyFileSecret
    } else if (v3.secret) secret = v3.secret
    else throw new Error('fișierul de cheie nu conține cheia secretă')
    return {
      meta,
      secret,
      keyPair: { electionId: meta.electionId, trusteeId: meta.trusteeId, publicKeyShare: meta.publicKeyShare, secretKey: secret.secretKey },
      version: 3,
    }
  }
  if (file?.version === 2) {
    const v2 = file as KeyFileV2
    let secretKey = v2.secretKey
    if (!secretKey) {
      if (!v2.encrypted) throw new Error('fișierul de cheie nu conține cheia secretă')
      if (!password) throw new Error('fișierul de cheie e criptat: trebuie parola')
      secretKey = new TextDecoder().decode(await openEncrypted(v2.encrypted as EncryptedSecret, password))
    }
    const meta = {
      format: KEY_FILE_FORMAT as typeof KEY_FILE_FORMAT,
      version: 3 as const,
      role: 'trustee' as const,
      electionId: v2.electionId,
      trusteeId: v2.trusteeId,
      publicKeyShare: v2.publicKeyShare,
      api: v2.api,
      createdAt: v2.createdAt,
    }
    return {
      meta,
      secret: { secretKey },
      keyPair: { electionId: v2.electionId, trusteeId: v2.trusteeId, publicKeyShare: v2.publicKeyShare, secretKey },
      version: 2,
    }
  }
  throw new Error('fișierul nu e un fișier de cheie al unui trustee (format sau versiune necunoscută)')
}

export function isKeyBundle(value: unknown): value is TrusteeKeyBundle {
  const v = value as Partial<TrusteeKeyBundle> | null
  return !!v && v.format === KEY_BUNDLE_FORMAT && v.version === 1 && Array.isArray(v.keys)
}
