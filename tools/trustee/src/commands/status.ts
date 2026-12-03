// status: starea scrutinului și a fiecărui trustee (cheie, la t-din-n părțile și confirmarea, decriptare).

import { thresholdLabel, type ApiClient } from '@evoting/api'
import { die } from '../output.js'

export async function status(client: ApiClient, electionId: string | undefined) {
  const e = await client.getElection(electionId ?? die('lipsește --election'))
  console.log(
    `${e.title}\nStare: ${e.status}\nDecriptarea cere: ${thresholdLabel(e.threshold, e.trustees.length)}\nCheia scrutinului: ${e.publicKey ?? '—'}\nBuletine: ${e.stats.ballots}\n`,
  )
  const mark = (ok: boolean) => (ok ? '✓' : '—')
  for (const t of e.trustees) {
    const dkg = e.threshold === null ? '' : `, părți ${mark(!!t.dkg)}, confirmare ${mark(t.dkgConfirmed)}`
    console.log(`  ${t.name} (${t.id}): cheie ${mark(!!t.publicKeyShare)}${dkg}, decriptare ${mark(t.partialDecryptionSubmitted)}`)
  }
}
