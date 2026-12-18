// Verificarea completă a unui scrutin: de pe server sau dintr-un fișier salvat,
// opțional față de hash-ul publicat independent. Codul de ieșire e 0 doar dacă trece tot.

import { readFile, writeFile } from 'node:fs/promises'
import { ApiError, createHttpClient, decimal, fetchAuditBundleStream, plural, type AuditBundleResponse } from '@evoting/api'
import { createTimestampVerifier, FREETSA_ROOT_PEM } from '@evoting/api/timestamp'
import { sequentialWork, verifyElection, type BallotWork, type StepId } from '@evoting/crypto'
import { createNodeWork, defaultThreads } from '@evoting/crypto/node'
import { CliExit, die, GREEN, RED, statusIcon } from '../output.js'

export interface VerifyOptions {
  api: string
  election?: string
  bundle?: string
  head?: string
  save?: string
  json?: boolean
  workers?: string
  /** Alte certificate rădăcină de încredere pentru marca de timp (PEM), pe lângă FreeTSA. */
  tsaCa?: string[]
  /** Un scrutin închis fără marcă de timp pică. */
  requireTimestamp?: boolean
}

/** Rădăcinile de încredere pentru marca de timp: FreeTSA și cele date cu --tsa-ca. */
export async function tsaRoots(files: string[] | undefined): Promise<string[]> {
  const extra = await Promise.all((files ?? []).map((f) => readFile(f, 'utf8')))
  return [FREETSA_ROOT_PEM, ...extra]
}

/**
 * `--workers N`: câte fire; 1 = totul în firul principal (ca înainte). Implicit, toate nucleele,
 * dar nu mai multe fire decât are rost (pornirea unui fir costă câteva zeci de ms): unul la 16 buletine.
 */
export function parseWorkers(value: string | undefined, ballots: number): number {
  if (value === undefined) return Math.max(1, Math.min(defaultThreads(), Math.ceil(ballots / 16)))
  const n = Number(value)
  if (!Number.isInteger(n) || n < 1 || n > 256) die('--workers se dă ca număr întreg între 1 și 256')
  return n
}

/** `--head SEQ:HASH`, hash-ul publicat independent pentru intrarea `seq`. */
export function parseHead(value: string | undefined) {
  if (!value) return undefined
  const m = /^(\d+):([0-9a-fA-F]{64})$/.exec(value.trim())
  if (!m) die('--head se dă ca SEQ:HASH, de exemplu 120:3fa4…')
  return { seq: Number(m![1]), hash: m![2].toLowerCase() }
}

async function loadBundle(options: VerifyOptions): Promise<AuditBundleResponse> {
  if (options.bundle) return JSON.parse(await readFile(options.bundle, 'utf8'))
  const id = options.election ?? die('lipsește --election (sau --bundle)')
  // în flux (NDJSON), ca serverul să nu construiască tot board-ul în memorie; un server mai vechi, fără ruta
  // de flux (404), primește cererea obișnuită
  const progress = !options.json && process.stdout.isTTY ? (n: number) => n % 500 === 0 && process.stdout.write(`\r  … descărcat ${n} buletine   `) : undefined
  const bundle = await fetchAuditBundleStream(options.api, id, progress || undefined).catch((err: unknown) => {
    if (err instanceof ApiError && err.status === 404 && !/Scrutinul nu există/.test(err.message)) return createHttpClient(options.api).getAuditBundle(id)
    throw err
  })
  if (progress) process.stdout.write('\r' + ' '.repeat(40) + '\r')
  if (options.save) await writeFile(options.save, JSON.stringify(bundle))
  return bundle
}

export async function verify(options: VerifyOptions) {
  const bundle = await loadBundle(options)
  const e = bundle.election
  const quiet = options.json
  if (!quiet) {
    console.log(`\n${e.title}  [${e.id}]`)
    console.log(
      `Stare: ${e.status} · ${plural(bundle.board.length, 'buletin', 'buletine')} · ${plural(bundle.registrations.length, 'credential înregistrat', 'credentiale înregistrate')}\n`,
    )
  }

  const publishedHead = parseHead(options.head)
  const threads = parseWorkers(options.workers, bundle.board.length)
  const work: BallotWork & { close?: () => Promise<void> } = threads > 1 ? createNodeWork(threads) : sequentialWork()
  const started = performance.now()
  const timings: Partial<Record<StepId, number>> = {}
  let current = null as StepId | null
  let stepStart = started
  let lastPrint = 0
  const verifying = verifyElection(
    // tot pachetul: și jurnalul de audit, și marca de timp
    bundle,
    {
      publishedHead,
      work,
      timestamp: createTimestampVerifier(await tsaRoots(options.tsaCa)),
      requireTimestamp: options.requireTimestamp,
      onProgress: (step, done, total) => {
        const now = performance.now()
        if (step !== current) {
          if (current) timings[current] = now - stepStart
          current = step
          stepStart = now
        }
        if (!quiet && process.stdout.isTTY && now - lastPrint > 200) {
          lastPrint = now
          process.stdout.write(`\r  … ${step}: ${done}/${total}   `)
        }
      },
    },
  )
  // firele se opresc și dacă verificarea aruncă; altfel procesul n-ar mai ieși
  const report = await verifying.finally(() => work.close?.())
  if (current) timings[current] = performance.now() - stepStart
  const total = performance.now() - started
  if (!quiet && process.stdout.isTTY) process.stdout.write('\r' + ' '.repeat(40) + '\r')

  if (quiet) {
    console.log(JSON.stringify({ ...report, threads, timingsMs: timings, totalMs: Math.round(total) }, null, 2))
  } else {
    report.steps.forEach((s, i) => {
      const t = timings[s.id] ? ` (${Math.round(timings[s.id]!)} ms)` : ''
      console.log(`${statusIcon(s.status)} ${i}. ${s.title}${t}`)
      for (const d of s.details) console.log(`     ${d}`)
      for (const f of s.failures) console.log(`     ${RED(`${f.where}:`)} ${f.message}`)
    })
    console.log(`\nUltimul hash al registrului: ${report.head}`)
    console.log(`Verificare completă în ${decimal(total / 1000, 2)} s, pe ${threads === 1 ? 'un fir' : `${threads} fire`}`)
    // cât timp votul e deschis (sau dacă scrutinul a fost anulat) nu există rezultat: se verifică doar ce s-a publicat
    // marca de timp poate lipsi și la un rezultat publicat: contează doar pasul decriptării
    const partial = report.steps.find((s) => s.id === 'decryption')?.status === 'skipped'
    console.log(
      !report.ok
        ? `\n${RED('VERIFICAREA A PICAT: rezultatul nu este de încredere.')}`
        : partial
          ? `\n${GREEN('REGISTRUL ESTE VERIFICAT.')} Rezultatul nu e publicat; se verifică după numărare.`
          : `\n${GREEN('REZULTATUL ESTE VERIFICAT.')}`,
    )
  }
  if (!report.ok) throw new CliExit(1)
}
