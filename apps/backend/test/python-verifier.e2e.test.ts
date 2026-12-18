// Verificatorul independent în Python (tools/verifier-python), scris doar după docs/SPECIFICATIE.md, pe un scrutin
// complet desfășurat pe serverul real și pe PostgreSQL: ceremonia automată a cheilor (prag 2 din 3), voturi cu revot,
// un audit Benaloh pe alt dispozitiv, închiderea cu marca autorității de timp de test, decriptarea a doi trustees și
// ștergerea datelor de identitate (GDPR). Pachetul de audit exportat trebuie să treacă (exit 0), unul modificat să
// pice (exit 1), iar datele care nu sunt un pachet de audit să dea exit 2.
//
// Python se ia din variabila PYTHON (sau `python3` / `python`, dacă au `cryptography` și `asn1crypto`). Fără el,
// testul e sărit; în CI, REQUIRE_PYTHON_VERIFIER=1 îl face obligatoriu.

import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { after, before, describe, it } from 'node:test'
import { decryptAsTrustee, electionParams, generateCnp, openKeyFile, prepareBallot, runKeyCeremony, submitBallot } from '@evoting/api'
import { encryptBallot, generateCredential } from '@evoting/crypto'
import { databaseAvailable, electionInput, resetDatabase, startServer, startTestTsa, type TestServer } from './helpers.js'

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url))
const PACKAGE_DIR = join(ROOT, 'tools', 'verifier-python')

/** Un interpretor Python cu pachetele verificatorului, sau null. */
function findPython(): string | null {
  const candidates = process.env.PYTHON ? [process.env.PYTHON] : ['python3', 'python']
  for (const cmd of candidates) {
    const probe = spawnSync(cmd, ['-c', 'import cryptography, asn1crypto'], { encoding: 'utf8' })
    if (probe.status === 0) return cmd
  }
  return null
}

const python = findPython()
const available = await databaseAvailable()
if (!python && process.env.REQUIRE_PYTHON_VERIFIER === '1')
  throw new Error('Verificatorul în Python e obligatoriu aici, dar nu am găsit Python cu cryptography și asn1crypto')

/** Rulează verificatorul fără să blocheze serverul (care e în același proces și îi răspunde la cereri). */
function verifier(args: string[]): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(python!, ['-m', 'evoting_verify', ...args], {
      env: { ...process.env, PYTHONPATH: PACKAGE_DIR, PYTHONIOENCODING: 'utf-8' },
    })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (b: Buffer) => (stdout += b.toString('utf8')))
    child.stderr.on('data', (b: Buffer) => (stderr += b.toString('utf8')))
    child.on('error', reject)
    child.on('close', (code) => resolve({ code, stdout, stderr }))
  })
}

describe('verificatorul independent (Python) pe un scrutin complet', { skip: !available || !python }, () => {
  let s: TestServer
  let tsa: Awaited<ReturnType<typeof startTestTsa>>
  let dir: string
  before(async () => {
    await resetDatabase()
    tsa = await startTestTsa()
    s = await startServer({ tsaUrl: tsa.url })
    dir = await mkdtemp(join(tmpdir(), 'evoting-python-'))
  })
  after(async () => {
    await s?.close()
    tsa?.server.close()
    if (dir) await rm(dir, { recursive: true, force: true })
  })

  it(
    'scrutinul exportat trece (exit 0); modificat pică (exit 1); fără rădăcina autorității de test pică; date nevalide: exit 2',
    { timeout: 300_000 },
    async () => {
      // configurarea și ceremonia automată (panoul comisiei): prag 2 din 3, cu revot
      const created = await s.api.createElection(
        electionInput({
          title: 'Verificatorul în Python',
          trustees: [{ name: 'Comisia' }, { name: 'Observatori' }, { name: 'Studenți' }],
          threshold: 2,
          allowRevote: true,
        }),
      )
      const password = 'parola ceremoniei de test'
      const { bundle: keyBundle } = await runKeyCeremony(s.api, created.election, created.trusteeTokens, { password, apiUrl: s.url })
      const cnps = Array.from({ length: 4 }, () => generateCnp(Math.random))
      await s.api.importEligible(created.election.id, cnps.join('\n'))
      const opened = await s.api.openElection(created.election.id)
      const id = opened.id

      // voturile: patru alegători, unul votează din nou (se numără ultimul)
      const voters = []
      for (const [i, cnp] of cnps.entries()) {
        const v = generateCredential()
        await s.api.registerOcr(id, { cnp, credentialPubkey: v.publicKey })
        await submitBallot(s.api, opened, v, prepareBallot(opened, v, i % 3))
        voters.push(v)
      }
      await submitBallot(s.api, opened, voters[0], prepareBallot(opened, voters[0], 2))

      // un buletin auditat (Benaloh), publicat sub cod și verificat pe alt dispozitiv
      const audited = encryptBallot(electionParams(opened), 1, generateCredential().secretKey, generateCredential().publicKey)
      const { code } = await s.anonymous.publishAuditedBallot(id, { ciphertexts: audited.ballot.ciphertexts, secrets: audited.secrets })

      // închiderea: marca autorității de timp de test
      await s.api.closeElection(id)
      let stamped = null
      for (let k = 0; k < 50 && !stamped; k++) {
        stamped = (await s.anonymous.getAuditBundle(id)).timestamp
        if (!stamped) await new Promise((r) => setTimeout(r, 100))
      }
      assert.ok(stamped, 'marca de timp lipsește')

      // decriptarea: doi din trei trustees, cu fișierele din pachetul ceremoniei
      for (const file of keyBundle.keys.slice(0, 2)) {
        const key = await openKeyFile(file, password)
        await decryptAsTrustee(s.api, key, key.secret.token!)
      }
      const tallied = await s.api.getElection(id)
      assert.equal(tallied.status, 'tallied')

      // ștergerea datelor de identitate (perioada de contestații e 0 în teste)
      await s.api.purgeIdentityData(id, id)

      const bundle = await s.anonymous.getAuditBundle(id)
      assert.ok(bundle.election.purgedAt)
      assert.equal(bundle.board.length, 5)
      const bundleFile = join(dir, 'pachet.json')
      const rootFile = join(dir, 'radacina-tsa-test.pem')
      await writeFile(bundleFile, JSON.stringify(bundle))
      await writeFile(rootFile, tsa.tsa.rootPem)

      // pachetul real: trece, cu marca obligatorie și verificată până la rădăcina autorității de test
      const ok = await verifier(['--bundle', bundleFile, '--tsa-ca', rootFile, '--require-timestamp', '--json'])
      assert.equal(ok.code, 0, ok.stdout + ok.stderr)
      const report = JSON.parse(ok.stdout) as { ok: boolean; head: string; steps: { id: string; status: string }[] }
      assert.equal(report.ok, true)
      assert.deepEqual(
        report.steps.map((x) => [x.id, x.status]),
        ['keys', 'chain', 'timestamp', 'credentials', 'proofs', 'aggregate', 'decryption', 'audit'].map((step) => [step, 'ok']),
      )
      assert.equal(report.head, bundle.head.hash)

      // același scrutin, descărcat de verificator direct de pe server, cu raportul lizibil
      const online = await verifier(['--api', s.url, '--election', id, '--tsa-ca', rootFile])
      assert.equal(online.code, 0, online.stdout + online.stderr)
      assert.match(online.stdout, /REZULTATUL ESTE VERIFICAT/)

      // un criptotext înlocuit (cu altul valid, din alt buletin): verificarea pică
      const tampered = structuredClone(bundle)
      tampered.board[1].ciphertexts[0] = tampered.board[2].ciphertexts[0]
      const tamperedFile = join(dir, 'modificat.json')
      await writeFile(tamperedFile, JSON.stringify(tampered))
      const bad = await verifier(['--bundle', tamperedFile, '--tsa-ca', rootFile])
      assert.equal(bad.code, 1, bad.stdout + bad.stderr)
      assert.match(bad.stdout, /VERIFICAREA A PICAT/)

      // un rezultat falsificat: pică
      const forged = structuredClone(bundle)
      forged.result!.counts[0].votes += 1
      const forgedFile = join(dir, 'rezultat-fals.json')
      await writeFile(forgedFile, JSON.stringify(forged))
      assert.equal((await verifier(['--bundle', forgedFile, '--tsa-ca', rootFile])).code, 1)

      // fără rădăcina autorității de test (doar FreeTSA), marca nu e de încredere
      assert.equal((await verifier(['--bundle', bundleFile])).code, 1)

      // date care nu sunt un pachet de audit
      const junk = join(dir, 'nu-e-pachet.json')
      await writeFile(junk, JSON.stringify({ election: { id } }))
      assert.equal((await verifier(['--bundle', junk])).code, 2)

      // buletinul auditat, luat după cod de pe server și reverificat independent
      const audit = await verifier(['audit-ballot', '--api', s.url, '--election', id, '--code', `${code.slice(0, 4)}-${code.slice(4).toLowerCase()}`])
      assert.equal(audit.code, 0, audit.stdout + audit.stderr)
    },
  )
})
