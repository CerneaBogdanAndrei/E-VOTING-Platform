// reveal: protocolul 2, după `keygen --no-wait` (sau după ce keygen a fost oprit în timp ce aștepta): trimite
// cheia publică Yᵢ cu dovada Schnorr din fișierul de cheie, după ce toți trustees și-au publicat angajamentul.
// Serverul verifică faptul că ea corespunde angajamentului publicat înainte.

import { createHttpClient, revealKey } from '@evoting/api'
import { loadKey } from '../key-file.js'
import { die, ok } from '../output.js'
import type { PasswordSource } from '../password.js'
import { reportKeys, waitForCommitments } from './keygen.js'

export interface RevealOptions extends PasswordSource {
  key?: string
  token?: string
  api?: string
  wait?: boolean
  waitMinutes?: number
}

export async function reveal(options: RevealOptions) {
  const key = await loadKey(options.key ?? die('lipsește --key'), options)
  if (!key.meta.keyProof) die('fișierul de cheie e în formatul vechi (versiunea 2): la scrutinele vechi cheia s-a trimis deja la keygen')
  const client = createHttpClient(options.api ?? key.meta.api)
  const token = options.token ?? key.secret.token ?? die('lipsește --token (sau TRUSTEE_TOKEN)')
  const e = await client.getElection(key.keyPair.electionId)
  console.log(`Scrutin: ${e.title} (${e.status})`)
  const me = e.trustees.find((t) => t.id === key.keyPair.trusteeId) ?? die('cheia nu aparține unui trustee al acestui scrutin')
  if (me.publicKeyShare) die('cheia a fost deja trimisă')
  if (options.wait === false && e.trustees.some((t) => !t.keyCommitment)) die('nu toți trustees și-au publicat angajamentul')
  await waitForCommitments(client, e.id, options.waitMinutes ?? 60)
  const updated = await revealKey(client, e.id, token, { keyPair: key.keyPair, keyProof: key.meta.keyProof! })
  ok(`Yᵢ = ${key.keyPair.publicKeyShare.slice(0, 16)}… trimisă; corespunde angajamentului publicat înainte`)
  reportKeys(updated)
}
