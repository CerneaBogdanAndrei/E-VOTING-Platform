// Trimiterea votului, rezistentă la răspunsurile pierdute: dacă serverul a primit votul, dar răspunsul nu a mai ajuns
// (rețea căzută, timeout), chitanța se ia din registrul public, după credential. Telefonul verifică local lanțul și
// semnătura intrării găsite, și că e chiar buletinul de acum (cu revotul, ultimul vot poate fi cel anterior).

import { ballotHash, type EncryptedBallot } from '@evoting/crypto'
import { recoverReceipt, submitBallot, type ApiClient, type BallotReceipt, type Election, type VoterCredential } from '../api'

/** Votul de acum e deja în registru? (căutare idempotentă, nu trimite nimic) */
export async function alreadyCast(api: ApiClient, electionId: string, credential: VoterCredential, prepared: EncryptedBallot): Promise<BallotReceipt | null> {
  const recovered = await recoverReceipt(api, electionId, credential.publicKey).catch(() => null)
  return recovered && recovered.ballotHash === ballotHash(prepared.ballot) ? recovered : null
}

/**
 * Trimite votul. `checkFirst` („Reîncearcă”, după o încercare fără răspuns): întâi se verifică dacă votul a ajuns deja,
 * iar dacă da, se întoarce chitanța lui fără să se trimită nimic. La o eroare, încă o verificare: votul poate fi ajuns.
 */
export async function sendBallot(
  api: ApiClient,
  election: Election,
  credential: VoterCredential,
  prepared: EncryptedBallot,
  { checkFirst = false }: { checkFirst?: boolean } = {},
): Promise<BallotReceipt> {
  try {
    const arrived = checkFirst ? await alreadyCast(api, election.id, credential, prepared) : null
    return arrived ?? (await submitBallot(api, election, credential, prepared))
  } catch (err) {
    const recovered = await alreadyCast(api, election.id, credential, prepared)
    if (recovered) return recovered
    throw err
  }
}
