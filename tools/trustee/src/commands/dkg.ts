// t-din-n: rundele 2 și 3 ale generării distribuite a cheii, după keygen.
//   share    publică angajamentele polinomului (cu termenul liber xᵢ din fișierul de cheie) și câte o parte
//            criptată pentru fiecare trustee; xᵢ nu părăsește calculatorul
//   confirm  deschide părțile primite de la ceilalți și le verifică față de angajamente; dacă toate trec,
//            confirmă; dacă una pică, depune contestația verificabilă public împotriva celui care a greșit

import { createHttpClient, type Election } from '@evoting/api'
import { dealShares, makeComplaint, openShare, type DkgDealing, type DkgParticipant } from '@evoting/crypto'
import { isEncrypted, readStoredKeyFile, unlockKeyFile, type KeyFile } from '../key-file.js'
import { bad, die, ok } from '../output.js'
import { passwordForExistingKey, type PasswordSource } from '../password.js'

export interface DkgOptions extends PasswordSource {
  key?: string
  token?: string
  api?: string
}

async function load(options: DkgOptions) {
  const keyPath = options.key ?? die('lipsește --key')
  const stored = await readStoredKeyFile(keyPath)
  const key = unlockKeyFile(stored, isEncrypted(stored) ? await passwordForExistingKey(options) : undefined)
  const client = createHttpClient(options.api ?? key.api)
  const token = options.token ?? die('lipsește --token (sau TRUSTEE_TOKEN)')
  const election = await client.getElection(key.electionId)
  console.log(`Scrutin: ${election.title} (${election.status})`)
  if (election.threshold === null) die('scrutinul nu are prag t-din-n: după keygen nu mai e nimic de făcut până la decriptare')
  if (election.status !== 'draft') die('generarea cheii se face doar în configurare')
  const me = election.trustees.find((t) => t.id === key.trusteeId) ?? die('cheia nu aparține unui trustee al acestui scrutin')
  if (me.publicKeyShare !== key.publicKeyShare) die('cheia publică din fișier diferă de cea înregistrată pe server')
  console.log(`Prag: ${election.threshold} din ${election.trustees.length}\n`)
  return { client, token, election, key }
}

/** Trustees în ordinea indicilor 1…n, cum îi vede protocolul. */
export const participantsOf = (e: Election): DkgParticipant[] =>
  e.trustees.map((t, k) => ({ trusteeId: t.id, index: k + 1, publicKeyShare: t.publicKeyShare ?? '' }))

export const dealingsOf = (e: Election): DkgDealing[] => e.trustees.filter((t) => t.dkg).map((t) => ({ trusteeId: t.id, ...t.dkg! }))

export async function share(options: DkgOptions) {
  const { client, token, election, key } = await load(options)
  const missing = election.trustees.filter((t) => !t.publicKeyShare)
  if (missing.length) die(`mai lipsesc cheile lui ${missing.map((t) => t.name).join(', ')}; părțile se trimit după ce le au toți`)
  if (election.trustees.find((t) => t.id === key.trusteeId)!.dkg) die('părțile au fost deja trimise')
  const dealing = dealShares(election.id, key, election.threshold!, participantsOf(election))
  const updated = await client.submitTrusteeDealing(election.id, token, dealing)
  ok(`${dealing.commitments.length} angajamente și ${dealing.shares.length} părți criptate trimise (fiecare o poate deschide doar destinatarul ei)`)
  const left = updated.trustees.filter((t) => !t.dkg).length
  console.log(
    left ? `  Mai așteaptă părțile de la ${left} trustees; apoi fiecare rulează „confirm”.` : '  Toți au trimis părțile: acum fiecare rulează „confirm”.',
  )
}

export async function confirm(options: DkgOptions) {
  const { client, token, election, key } = await load(options)
  const pending = election.trustees.filter((t) => !t.dkg)
  if (pending.length) die(`mai lipsesc părțile lui ${pending.map((t) => t.name).join(', ')}`)
  const participants = participantsOf(election)
  const self = participants.find((p) => p.trusteeId === key.trusteeId)!
  for (const [i, dealer] of participants.entries()) {
    const t = election.trustees[i]
    const opened = openShare(election.id, key as KeyFile, self, dealer, { trusteeId: t.id, ...t.dkg! })
    if (opened.ok) {
      ok(`partea de la ${t.name} corespunde angajamentelor lui`)
      continue
    }
    bad(`partea de la ${t.name}: ${opened.reason}`)
    await client.confirmTrusteeShares(election.id, token, { complaint: makeComplaint(election.id, key, dealer) })
    die(`contestația împotriva lui ${t.name} a fost depusă și acceptată: partea lui a fost anulată și trebuie retrimisă („share”), apoi toți confirmă din nou`)
  }
  const updated = await client.confirmTrusteeShares(election.id, token, { ok: true })
  ok('toate părțile primite sunt corecte; confirmarea a fost trimisă')
  const left = updated.trustees.filter((t) => !t.dkgConfirmed).length
  console.log(left ? `  Mai așteaptă confirmarea a ${left} trustees.` : '  Toți au confirmat: cheia scrutinului e gata, iar comisia poate deschide votul.')
}
