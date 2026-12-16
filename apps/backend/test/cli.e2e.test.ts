// CLI-urile reale (tools/trustee, tools/verifier) rulate ca procese separate contra
// serverului de test: keygen, decrypt (cu verificarea board-ului) și verificarea publică.

import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { prepareBallot, submitBallot } from '@evoting/api'
import { generateCredential } from '@evoting/crypto'
import { databaseAvailable, electionInput, resetDatabase, startServer, type TestServer } from './helpers.js'

const run = promisify(execFile)
const root = fileURLToPath(new URL('../../../../', import.meta.url))
const TRUSTEE = join(root, 'tools/trustee/dist/cli.js')
const VERIFIER = join(root, 'tools/verifier/dist/cli.js')

const available = (await databaseAvailable()) && existsSync(TRUSTEE) && existsSync(VERIFIER)
if (!existsSync(TRUSTEE)) console.log('# CLI-urile nu sunt construite (npm run build -w @evoting/trustee -w @evoting/verifier): testele CLI sunt sărite')

/** Rulează un CLI; întoarce stdout și codul de ieșire (fără să arunce la cod ≠ 0). */
async function cli(script: string, args: string[], cwd: string, env: Record<string, string> = {}) {
  try {
    const { stdout } = await run(process.execPath, [script, ...args], { cwd, env: { ...process.env, ...env } })
    return { code: 0, stdout }
  } catch (err) {
    const e = err as { code?: number; stdout?: string; stderr?: string }
    return { code: e.code ?? 1, stdout: `${e.stdout ?? ''}${e.stderr ?? ''}` }
  }
}

describe('backend: CLI-urile trustee și verificator contra serverului real', { skip: !available }, () => {
  let s: TestServer
  let dir: string
  before(async () => {
    await resetDatabase()
    s = await startServer()
    dir = await mkdtemp(join(tmpdir(), 'evoting-cli-'))
  })
  after(async () => {
    await s?.close()
  })

  it('keygen → vot → decrypt → verify, cu fișierele de cheie pe disc', { timeout: 120_000 }, async () => {
    const { election, trusteeTokens } = await s.api.createElection(electionInput())
    const api = ['--api', s.url, '--election', election.id]

    // primul trustee își criptează fișierul de cheie cu o parolă și publică doar angajamentul (--no-wait);
    // al doilea publică angajamentul, vede că le au toți și își trimite cheia; apoi primul, cu „reveal”
    const PASSWORD = 'parola-trustee-1'
    for (const [i, t] of trusteeTokens.entries()) {
      const extra = i === 0 ? ['--password', PASSWORD, '--no-wait'] : []
      const r = await cli(TRUSTEE, ['keygen', ...api, '--trustee', t.trusteeId, '--token', t.token, ...extra], dir)
      assert.equal(r.code, 0, r.stdout)
      assert.match(r.stdout, /angajamentul cheii/)
      const file = JSON.parse(await readFile(join(dir, `${t.trusteeId}.trustee-key.json`), 'utf8'))
      assert.equal(file.format, 'evoting-trustee-key')
      assert.equal(file.version, 3)
      assert.equal(file.trusteeId, t.trusteeId)
      assert.match(file.keyCommitment, /^[0-9a-f]{64}$/)
      if (i === 0) {
        assert.equal(file.secret, undefined)
        assert.equal(file.encrypted.cipher, 'aes-256-gcm')
      } else assert.ok(file.secret.secretKey)
      // a doua rulare nu suprascrie cheia
      assert.notEqual((await cli(TRUSTEE, ['keygen', ...api, '--trustee', t.trusteeId, '--token', t.token], dir)).code, 0)
    }
    const [first] = trusteeTokens
    const firstKey = ['--key', `${first.trusteeId}.trustee-key.json`, '--token', first.token]
    assert.notEqual((await cli(TRUSTEE, ['reveal', ...firstKey, '--password', 'parola-gresita'], dir)).code, 0)
    const revealed = await cli(TRUSTEE, ['reveal', ...firstKey, '--password', PASSWORD], dir)
    assert.equal(revealed.code, 0, revealed.stdout)
    assert.match(revealed.stdout, /toți trustees au trimis cheile/)
    const status = await cli(TRUSTEE, ['status', ...api], dir)
    assert.equal(status.code, 0)
    assert.match(status.stdout, /cheie ✓/)

    await s.api.importEligible(election.id, '5040312170018\n6050101400015')
    const opened = await s.api.openElection(election.id)
    for (const [i, cnp] of ['5040312170018', '6050101400015'].entries()) {
      const v = generateCredential()
      await s.api.registerOcr(election.id, { cnp, credentialPubkey: v.publicKey })
      await submitBallot(s.api, opened, v, prepareBallot(opened, v, i))
    }

    // decriptarea refuză înainte de închidere
    const early = await cli(TRUSTEE, ['decrypt', '--key', `${trusteeTokens[0].trusteeId}.trustee-key.json`, '--token', trusteeTokens[0].token], dir)
    assert.notEqual(early.code, 0)
    await s.api.closeElection(election.id)
    // fișierul criptat: fără parolă sau cu parolă greșită, decriptarea nu pornește
    const noPass = await cli(TRUSTEE, ['decrypt', '--key', `${trusteeTokens[0].trusteeId}.trustee-key.json`, '--token', trusteeTokens[0].token], dir)
    assert.notEqual(noPass.code, 0)
    assert.match(noPass.stdout, /criptat/)
    const wrongPass = await cli(TRUSTEE, ['decrypt', '--key', `${trusteeTokens[0].trusteeId}.trustee-key.json`, '--token', trusteeTokens[0].token], dir, {
      TRUSTEE_KEY_PASSWORD: 'gresit',
    })
    assert.notEqual(wrongPass.code, 0)
    for (const [i, t] of trusteeTokens.entries()) {
      const r = await cli(
        TRUSTEE,
        ['decrypt', '--key', `${t.trusteeId}.trustee-key.json`, '--token', t.token],
        dir,
        i === 0 ? { TRUSTEE_KEY_PASSWORD: PASSWORD } : {},
      )
      assert.equal(r.code, 0, r.stdout)
    }
    assert.equal((await s.api.getElection(election.id)).status, 'tallied')

    const verify = await cli(VERIFIER, [...api, '--save', 'arhiva.json'], dir)
    assert.equal(verify.code, 0, verify.stdout)
    assert.match(verify.stdout, /REZULTATUL ESTE VERIFICAT/)
    const offline = await cli(VERIFIER, ['--bundle', 'arhiva.json', '--json'], dir)
    assert.equal(offline.code, 0)
    const report = JSON.parse(offline.stdout)
    assert.equal(report.ok, true)
    assert.equal(report.ballots, 2)
    assert.equal(report.threads, 1)
    // aceeași verificare pe două fire (worker_threads): același raport
    const parallel = await cli(VERIFIER, ['--bundle', 'arhiva.json', '--json', '--workers', '2'], dir)
    assert.equal(parallel.code, 0, parallel.stdout)
    const parallelReport = JSON.parse(parallel.stdout)
    assert.equal(parallelReport.threads, 2)
    assert.deepEqual(parallelReport.steps, report.steps)
    assert.notEqual((await cli(VERIFIER, ['--bundle', 'arhiva.json', '--workers', 'zero'], dir)).code, 0)
    // un fișier de audit Benaloh incomplet: codul 2 („nu se poate verifica”), nu 1 („aplicația a trișat”)
    await writeFile(join(dir, 'audit-incomplet.json'), JSON.stringify({ electionId: election.id, secrets: { choice: 0 } }))
    const audit = await cli(VERIFIER, ['audit-ballot', ...api, '--file', 'audit-incomplet.json'], dir)
    assert.equal(audit.code, 2, audit.stdout)
    assert.match(audit.stdout, /Datele de audit sunt incomplete/)
    // hash publicat independent greșit → codul 1
    const bad = await cli(VERIFIER, [...api, '--head', `1:${'0'.repeat(64)}`], dir)
    assert.equal(bad.code, 1)
  })

  it('t-din-n cu CLI-ul: keygen, share, confirm, apoi decrypt doar de doi din trei trustees', { timeout: 180_000 }, async () => {
    const trustees = [{ name: 'A' }, { name: 'B' }, { name: 'C' }]
    const { election, trusteeTokens } = await s.api.createElection(electionInput({ title: 'Prag prin CLI', trustees, threshold: 2 }))
    const api = ['--api', s.url, '--election', election.id]
    const keyOf = (i: number) => ['--key', `${trusteeTokens[i].trusteeId}.trustee-key.json`, '--token', trusteeTokens[i].token]
    for (const t of trusteeTokens)
      assert.equal((await cli(TRUSTEE, ['keygen', ...api, '--trustee', t.trusteeId, '--token', t.token, '--no-wait'], dir)).code, 0)
    for (const i of [0, 1, 2]) {
      const r = await cli(TRUSTEE, ['reveal', ...keyOf(i)], dir)
      assert.equal(r.code, 0, r.stdout)
    }
    // confirm înainte de share: refuzat, cu explicația
    const early = await cli(TRUSTEE, ['confirm', ...keyOf(0)], dir)
    assert.notEqual(early.code, 0)
    assert.match(early.stdout, /mai lipsesc părțile/)
    for (const i of [0, 1, 2]) {
      const r = await cli(TRUSTEE, ['share', ...keyOf(i)], dir)
      assert.equal(r.code, 0, r.stdout)
    }
    for (const i of [0, 1, 2]) {
      const r = await cli(TRUSTEE, ['confirm', ...keyOf(i)], dir)
      assert.equal(r.code, 0, r.stdout)
      assert.match(r.stdout, /corespunde angajamentelor/)
    }
    await s.api.importEligible(election.id, '5040312170018\n6050101400015\n1960101400011')
    const opened = await s.api.openElection(election.id)
    for (const [i, cnp] of ['5040312170018', '6050101400015', '1960101400011'].entries()) {
      const v = generateCredential()
      await s.api.registerOcr(election.id, { cnp, credentialPubkey: v.publicKey })
      await submitBallot(s.api, opened, v, prepareBallot(opened, v, i === 2 ? 0 : 1))
    }
    await s.api.closeElection(election.id)
    const first = await cli(TRUSTEE, ['decrypt', ...keyOf(2)], dir)
    assert.equal(first.code, 0, first.stdout)
    assert.match(first.stdout, /Mai lipsește o decriptare/)
    const second = await cli(TRUSTEE, ['decrypt', ...keyOf(0)], dir)
    assert.equal(second.code, 0, second.stdout)
    assert.match(second.stdout, /pragul de 2 decriptări/)
    const verify = await cli(VERIFIER, api, dir)
    assert.equal(verify.code, 0, verify.stdout)
    assert.match(verify.stdout, /REZULTATUL ESTE VERIFICAT/)
  })
})
