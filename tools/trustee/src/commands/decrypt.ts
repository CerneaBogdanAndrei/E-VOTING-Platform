// decrypt: după închiderea votului, verifică registrul, cheile, jurnalul și agregatul, apoi trimite decriptarea
// parțială. Cu --key, pentru un trustee; cu --bundle, pentru toți trustees din pachetul ceremoniei automate
// (panoul comisiei), cu token-urile din pachet. Logica e în @evoting/api (decryptAsTrustee), comună cu panoul.

import { createHttpClient, decryptAsTrustee, plural, TrusteeCheckError, type ApiClient, type Election, type OpenedKeyFile } from '@evoting/api'
import { createTimestampVerifier, FREETSA_ROOT_PEM } from '@evoting/api/timestamp'
import type { VerificationReport } from '@evoting/crypto'
import { readFile } from 'node:fs/promises'
import { createNodeWork } from '@evoting/crypto/node'
import { loadBundle, loadKey } from '../key-file.js'
import { bad, CliExit, die, ok } from '../output.js'
import type { PasswordSource } from '../password.js'

export interface DecryptOptions extends PasswordSource {
  key?: string
  bundle?: string
  token?: string
  /** Doar dacă a fost dat explicit; altfel se folosește URL-ul din fișierul de cheie. */
  api?: string
  /** Alte rădăcini de încredere pentru marca de timp (PEM), pe lângă FreeTSA. */
  tsaCa?: string[]
}

function printReport(verification: VerificationReport) {
  for (const s of verification.steps) {
    if (s.id === 'decryption') continue
    if (s.status === 'fail') {
      bad(s.title)
      for (const f of s.failures.slice(0, 5)) console.log(`      ${f.where}: ${f.message}`)
    } else if (s.status === 'ok') ok(s.title)
  }
}

async function decryptOne(client: ApiClient, key: OpenedKeyFile, token: string, roots: string[]): Promise<Election> {
  const bundle = await client.getAuditBundle(key.keyPair.electionId)
  console.log(`Scrutin: ${bundle.election.title} (${bundle.election.status})\nBuletine pe board: ${bundle.board.length}\nTrustee: ${key.keyPair.trusteeId}\n`)
  console.log('Verific registrul înainte de decriptare…')
  // semnăturile și dovezile se verifică pe toate nucleele (pentru câteva buletine, un singur fir ajunge)
  const work = bundle.board.length >= 32 ? createNodeWork() : undefined
  try {
    const { election, report: verification } = await decryptAsTrustee(client, key, token, {
      bundle,
      verify: { work, timestamp: createTimestampVerifier(roots) },
    })
    printReport(verification)
    ok(
      bundle.election.threshold === null
        ? 'decriptarea parțială (valorile Dᵢⱼ cu dovezi Chaum-Pedersen) a fost trimisă'
        : `partea x'ⱼ refăcută din părțile primite corespunde cheii de verificare Y'ⱼ; decriptarea parțială a fost trimisă`,
    )
    return election
  } catch (err) {
    if (err instanceof TrusteeCheckError) {
      printReport(err.report)
      die('verificarea a picat; nu trimit decriptarea parțială')
    }
    if (err instanceof CliExit) throw err
    return die(err instanceof Error ? err.message : String(err))
  } finally {
    await work?.close()
  }
}

async function printOutcome(client: ApiClient, updated: Election) {
  if (updated.status === 'tallied') {
    const result = await client.getResult(updated.id)
    ok(
      updated.threshold === null
        ? 'toți trustees au decriptat; rezultatul e publicat:'
        : `pragul de ${updated.threshold} decriptări a fost atins; rezultatul e publicat:`,
    )
    for (const c of updated.candidates) console.log(`      ${c.name}: ${result.counts.find((x) => x.candidateId === c.id)?.votes ?? 0}`)
  } else {
    const done = updated.trustees.filter((t) => t.partialDecryptionSubmitted).length
    const left = (updated.threshold ?? updated.trustees.length) - done
    console.log(left === 1 ? '  Mai lipsește o decriptare.' : `  Mai lipsesc ${plural(left, 'decriptare', 'decriptări')}.`)
  }
}

export async function decrypt(options: DecryptOptions) {
  const roots = [FREETSA_ROOT_PEM, ...(await Promise.all((options.tsaCa ?? []).map((f) => readFile(f, 'utf8'))))]
  if (options.bundle) {
    const { bundle, keys } = await loadBundle(options.bundle, options)
    const client = createHttpClient(options.api ?? bundle.api)
    let updated: Election | null = null
    for (const key of keys) {
      if (updated?.status === 'tallied') break
      const current = await client.getElection(bundle.electionId)
      if (current.status === 'tallied') {
        updated = current
        break
      }
      if (current.trustees.find((t) => t.id === key.keyPair.trusteeId)?.partialDecryptionSubmitted) continue
      updated = await decryptOne(client, key, key.secret.token ?? die(`pachetul nu are token-ul trustee-ului ${key.keyPair.trusteeId}`), roots)
    }
    if (updated) await printOutcome(client, updated)
    return
  }
  const key = await loadKey(options.key ?? die('lipsește --key (sau --bundle)'), options)
  const client = createHttpClient(options.api ?? key.meta.api)
  const token = options.token ?? key.secret.token ?? die('lipsește --token (sau TRUSTEE_TOKEN)')
  await printOutcome(client, await decryptOne(client, key, token, roots))
}
