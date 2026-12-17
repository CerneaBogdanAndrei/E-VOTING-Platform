// keygen: generează local xᵢ, salvează fișierul de cheie (opțional criptat cu parolă), apoi:
//   protocolul 2: publică angajamentul cheii, așteaptă angajamentele celorlalți trustees și abia apoi trimite
//                 Yᵢ cu dovada Schnorr (cu --no-wait se oprește după angajament; cheia se trimite cu „reveal”);
//   protocolul 1 (scrutinele vechi): trimite direct Yᵢ cu dovada.

import { newTrusteeKey, plural, revealKey, sealKeyFile, type ApiClient, type Election } from '@evoting/api'
import { keyFileExists, writeKeyFile } from '../key-file.js'
import { die, ok } from '../output.js'
import { passwordForNewKey, type PasswordSource } from '../password.js'

export interface KeygenOptions extends PasswordSource {
  api: string
  election?: string
  trustee?: string
  token?: string
  out?: string
  /** --no-wait: doar angajamentul; cheia se trimite mai târziu, cu `reveal`. */
  wait?: boolean
  /** Cât așteaptă angajamentele celorlalți (minute). */
  waitMinutes?: number
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Așteaptă până când toți trustees și-au publicat angajamentul (sau expiră timpul). */
export async function waitForCommitments(client: ApiClient, electionId: string, minutes: number): Promise<Election> {
  const deadline = Date.now() + minutes * 60_000
  let announced = -1
  for (;;) {
    const e = await client.getElection(electionId)
    const left = e.trustees.filter((t) => !t.keyCommitment)
    if (left.length === 0) return e
    if (left.length !== announced) {
      console.log(`  Aștept angajamentele de la: ${left.map((t) => t.name).join(', ')} (Ctrl+C oprește; cheia se trimite apoi cu „reveal”)`)
      announced = left.length
    }
    if (Date.now() > deadline) die(`după ${minutes} minute încă lipsesc angajamente; rulează „reveal” când le au toți`)
    await sleep(3000)
  }
}

export async function keygen(client: ApiClient, options: KeygenOptions) {
  const electionId = options.election ?? die('lipsește --election')
  const trusteeId = options.trustee ?? die('lipsește --trustee')
  const token = options.token ?? die('lipsește --token (sau TRUSTEE_TOKEN)')
  const out = options.out ?? `${trusteeId}.trustee-key.json`
  if (await keyFileExists(out)) die(`fișierul ${out} există deja; nu suprascriu o cheie existentă`)

  const election = await client.getElection(electionId)
  const trustee = election.trustees.find((t) => t.id === trusteeId) ?? die(`trustee-ul ${trusteeId} nu există în scrutin`)
  if (trustee.publicKeyShare) die('acest trustee și-a trimis deja cheia')
  if (trustee.keyCommitment) die('acest trustee și-a publicat deja angajamentul cheii: trimite cheia cu „reveal --key <fișier>”')
  console.log(`Scrutin: ${election.title}\nTrustee: ${trustee.name}\n`)

  const password = await passwordForNewKey(options)
  const key = newTrusteeKey(electionId, trusteeId)
  // fișierul se scrie înainte de orice trimitere: dacă trimiterea reușește, cheia nu se poate pierde
  await writeKeyFile(out, await sealKeyFile({ keyPair: key.keyPair, keyProof: key.keyProof, api: options.api }, password))
  ok(
    password
      ? `cheia secretă xᵢ salvată criptată (scrypt + AES-256-GCM, cu metadatele fișierului autentificate) în ${out}. Fără parolă nu poate fi folosită.`
      : `cheia secretă xᵢ salvată în ${out} (permisiuni 600). Păstreaz-o offline până la numărare; cu --encrypt ar fi protejată și de o parolă.`,
  )

  if (election.protocolVersion >= 2) {
    await client.commitTrusteeKey(electionId, token, { trusteeId, commitment: key.commitment })
    ok(`angajamentul cheii (${key.commitment.slice(0, 16)}…) publicat; cheia se trimite după ce îl publică toți trustees`)
    if (options.wait === false) {
      console.log(`  Când toți și-au publicat angajamentul: npx evoting-trustee reveal --key ${out} --token <token>`)
      return
    }
    await waitForCommitments(client, electionId, options.waitMinutes ?? 60)
    ok('toți trustees și-au publicat angajamentul')
  }
  const updated = await revealKey(client, electionId, token, key)
  ok(`Yᵢ = ${key.keyPair.publicKeyShare.slice(0, 16)}… trimisă, cu dovada Schnorr`)
  reportKeys(updated)
}

export function reportKeys(updated: Election) {
  if (updated.publicKey) ok(`toți trustees au trimis cheile; cheia scrutinului Y = ${updated.publicKey.slice(0, 16)}…`)
  else {
    const left = updated.trustees.filter((t) => !t.publicKeyShare).length
    console.log(left === 1 ? '  Mai lipsește o cheie.' : `  Mai lipsesc ${plural(left, 'cheie', 'chei')}.`)
  }
}
