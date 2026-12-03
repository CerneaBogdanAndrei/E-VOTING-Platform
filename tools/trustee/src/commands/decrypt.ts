// decrypt: după închiderea votului, verifică board-ul și agregatul, apoi trimite decriptarea parțială.

import { createHttpClient, plural } from '@evoting/api'
import { partialDecrypt, thresholdKey, verifyElection } from '@evoting/crypto'
import { createNodeWork } from '@evoting/crypto/node'
import { isEncrypted, readStoredKeyFile, unlockKeyFile } from '../key-file.js'
import { bad, die, ok } from '../output.js'
import { passwordForExistingKey, type PasswordSource } from '../password.js'
import { dealingsOf, participantsOf } from './dkg.js'

export interface DecryptOptions extends PasswordSource {
  key?: string
  token?: string
  /** Doar dacă a fost dat explicit; altfel se folosește URL-ul din fișierul de cheie. */
  api?: string
}

export async function decrypt(options: DecryptOptions) {
  const keyPath = options.key ?? die('lipsește --key')
  const stored = await readStoredKeyFile(keyPath)
  const key = unlockKeyFile(stored, isEncrypted(stored) ? await passwordForExistingKey(options) : undefined)
  const client = createHttpClient(options.api ?? key.api)
  const token = options.token ?? die('lipsește --token (sau TRUSTEE_TOKEN)')
  const bundle = await client.getAuditBundle(key.electionId)
  const e = bundle.election
  console.log(`Scrutin: ${e.title} (${e.status})\nBuletine pe board: ${bundle.board.length}\n`)
  if (e.status !== 'closed') die('decriptarea se face doar după închiderea votului, înainte de publicarea rezultatului')
  const me = e.trustees.find((t) => t.id === key.trusteeId) ?? die('cheia nu aparține unui trustee al acestui scrutin')
  if (me.publicKeyShare !== key.publicKeyShare) die('cheia publică din fișier diferă de cea înregistrată pe server')
  if (me.partialDecryptionSubmitted) die('decriptarea parțială a fost deja trimisă')

  // Trustee-ul nu decriptează orbește: verifică întâi board-ul și că agregatul e suma lui.
  // Altfel un server rău-intenționat i-ar putea cere să decripteze un buletin individual.
  console.log('Verific board-ul înainte de decriptare…')
  // semnăturile și dovezile se verifică pe toate nucleele (pentru câteva buletine, un singur fir ajunge)
  const work = bundle.board.length >= 32 ? createNodeWork() : undefined
  const report = await verifyElection({ ...bundle, result: null }, { work }).finally(() => work?.close())
  for (const s of report.steps) {
    if (s.id === 'decryption') continue
    if (s.status === 'fail') {
      bad(s.title)
      for (const f of s.failures.slice(0, 5)) console.log(`      ${f.where}: ${f.message}`)
    } else ok(s.title)
  }
  if (!report.ok) die('verificarea a picat; nu trimit decriptarea parțială')

  // t-din-n: se decriptează cu partea x'ⱼ = Σᵢ sᵢⱼ (din părțile primite), verificată față de Y'ⱼ
  const share = e.threshold === null ? key : { ...key, ...thresholdKey(e.id, key, participantsOf(e), dealingsOf(e)) }
  if (e.threshold !== null) ok(`partea x'ⱼ refăcută din părțile primite corespunde cheii de verificare Y'ⱼ publice`)
  const partial = partialDecrypt(
    e.threshold === null ? key : { ...key, secretKey: share.secretKey, publicKeyShare: me.verificationKey! },
    bundle.tally.aggregate!,
  )
  const updated = await client.submitPartialDecryption(key.electionId, token, partial)
  ok(`decriptarea parțială (${partial.shares.length} valori Dᵢⱼ cu dovezi Chaum-Pedersen) a fost trimisă`)
  if (updated.status === 'tallied') {
    const result = await client.getResult(key.electionId)
    ok(e.threshold === null ? 'toți trustees au decriptat; rezultatul e publicat:' : `pragul de ${e.threshold} decriptări a fost atins; rezultatul e publicat:`)
    for (const c of updated.candidates) console.log(`      ${c.name}: ${result.counts.find((x) => x.candidateId === c.id)?.votes ?? 0}`)
  } else {
    const done = updated.trustees.filter((t) => t.partialDecryptionSubmitted).length
    const left = (updated.threshold ?? updated.trustees.length) - done
    console.log(left === 1 ? '  Mai lipsește o decriptare.' : `  Mai lipsesc ${plural(left, 'decriptare', 'decriptări')}.`)
  }
}
