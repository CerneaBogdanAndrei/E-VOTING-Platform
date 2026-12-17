// Fișierul cu cheia secretă xᵢ a trustee-ului, pe disc: rămâne pe calculatorul lui, cu permisiuni 600, nu se
// suprascrie niciodată și, opțional, e criptat cu o parolă. Formatul (versiunea 3, cu metadatele legate de
// criptare ca AAD) e în @evoting/api (trustee/keyfile.ts), comun cu ceremonia automată din panoul comisiei;
// fișierele versiunii 2, scrise de CLI-ul de dinainte de 1.0, se citesc în continuare.

import { access, readFile, writeFile } from 'node:fs/promises'
import { isKeyBundle, isKeyFileEncrypted, openKeyFile, type KeyFileV3, type OpenedKeyFile, type StoredKeyFile, type TrusteeKeyBundle } from '@evoting/api'
import { passwordForExistingKey, type PasswordSource } from './password.js'

export async function keyFileExists(path: string): Promise<boolean> {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}

/** Scrie fișierul doar dacă nu există (`wx`), cu permisiuni 600. */
export async function writeKeyFile(path: string, file: KeyFileV3 | TrusteeKeyBundle) {
  await writeFile(path, JSON.stringify(file, null, 2) + '\n', { mode: 0o600, flag: 'wx' })
}

export async function readJson(path: string): Promise<unknown> {
  return JSON.parse(await readFile(path, 'utf8'))
}

/** Fișierul de cheie deschis (cerând parola dacă e criptat). */
export async function loadKey(path: string, source: PasswordSource): Promise<OpenedKeyFile> {
  const stored = (await readJson(path)) as StoredKeyFile
  if (isKeyBundle(stored)) throw new Error(`${path} e un pachet cu cheile tuturor trustees: folosește --bundle`)
  return openKeyFile(stored, isKeyFileEncrypted(stored) ? await passwordForExistingKey(source) : undefined)
}

/** Pachetul ceremoniei automate, cu toate cheile deschise (aceeași parolă pentru toate). */
export async function loadBundle(path: string, source: PasswordSource): Promise<{ bundle: TrusteeKeyBundle; keys: OpenedKeyFile[] }> {
  const bundle = await readJson(path)
  if (!isKeyBundle(bundle)) throw new Error(`${path} nu e un pachet de chei (evoting-trustee-key-bundle)`)
  const password = bundle.keys.some(isKeyFileEncrypted) ? await passwordForExistingKey(source) : undefined
  const keys: OpenedKeyFile[] = []
  for (const k of bundle.keys) keys.push(await openKeyFile(k, password))
  return { bundle, keys }
}
