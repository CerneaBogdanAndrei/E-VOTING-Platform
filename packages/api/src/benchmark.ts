// Măsurătorile de pe telefon cerute de planul de evaluare: cât durează criptarea unui buletin cu
// dovezile lui, verificarea lui (ce face serverul la primire) și auditul Benaloh, pe dispozitivul real.
// Aceeași funcție rulează în aplicație (ecranul „Măsurători”) și în testele din Node.

import { auditBallot, encryptBallot, generateCredential, pointToHex, randomScalar, G, verifyBallot, type ElectionParams } from '@evoting/crypto'

export interface TimingStats {
  /** Milisecunde: media, mediana, percentila 95, minimul și maximul. */
  avg: number
  p50: number
  p95: number
  min: number
  max: number
}

export interface BenchmarkResult {
  candidates: number
  contests: number
  iterations: number
  /** Criptarea și dovezile ZK (ce face telefonul la vot). */
  encryptMs: TimingStats
  /** Verificarea completă: semnătura și dovezile (ce face serverul și verificatorul la fiecare buletin). */
  verifyMs: TimingStats
  /** Provocarea Benaloh: recriptarea cu r-urile dezvăluite. */
  auditMs: TimingStats
  /** Mărimea buletinului trimis, în octeți (JSON). */
  ballotBytes: number
  totalMs: number
}

const round = (x: number) => Math.round(x * 100) / 100

/** Statisticile unei liste de durate. */
export function timingStats(samples: readonly number[]): TimingStats {
  if (samples.length === 0) return { avg: 0, p50: 0, p95: 0, min: 0, max: 0 }
  const sorted = [...samples].sort((a, b) => a - b)
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1))]
  return {
    avg: round(sorted.reduce((a, b) => a + b, 0) / sorted.length),
    p50: round(at(0.5)),
    p95: round(at(0.95)),
    min: round(sorted[0]),
    max: round(sorted[sorted.length - 1]),
  }
}

export interface BenchmarkOptions {
  /** Câte opțiuni are buletinul (implicit 4: trei candidați și votul alb). */
  candidates?: number
  /** Mai multe scrutine pe buletin, de exemplu [4, 3]; suma lor înlocuiește `candidates`. */
  contests?: readonly number[]
  iterations?: number
  /** Ceasul; implicit performance.now (sau Date.now unde lipsește). */
  now?: () => number
  /** După fiecare buletin; aplicația cedează aici controlul, ca ecranul să rămână viu. */
  onProgress?: (done: number, total: number) => void | Promise<void>
}

/** Rulează măsurătorile pe un scrutin de test (cheie generată local, nimic trimis nicăieri). */
export async function runBallotBenchmark(options: BenchmarkOptions = {}): Promise<BenchmarkResult> {
  const now = options.now ?? (typeof performance !== 'undefined' ? () => performance.now() : () => Date.now())
  const sizes = options.contests && options.contests.length > 1 ? options.contests : [options.candidates ?? 4]
  const n = sizes.reduce((a, b) => a + b, 0)
  const iterations = Math.max(1, Math.floor(options.iterations ?? 20))
  const params: ElectionParams = {
    electionId: 'masuratori-telefon',
    publicKey: pointToHex(G.multiply(randomScalar() || 1n)),
    candidateCount: n,
    ...(sizes.length > 1 ? { contests: [...sizes] } : {}),
  }
  const credential = generateCredential()
  const encrypt: number[] = []
  const verify: number[] = []
  const audit: number[] = []
  let ballotBytes = 0
  const started = now()
  for (let k = 0; k < iterations; k++) {
    // câte o alegere în fiecare scrutin, prin rotație
    let offset = 0
    const picks = sizes.map((size) => {
      const p = offset + (k % size)
      offset += size
      return p
    })
    let t = now()
    const prepared = encryptBallot(params, sizes.length > 1 ? picks : picks[0], credential.secretKey, credential.publicKey)
    encrypt.push(now() - t)
    t = now()
    const check = verifyBallot(params, prepared.ballot)
    verify.push(now() - t)
    if (!check.ok) throw new Error(`Buletinul de test nu trece verificarea: ${check.reason}`)
    t = now()
    const a = auditBallot(params, prepared.ballot.ciphertexts, prepared.secrets)
    audit.push(now() - t)
    if (!a.ok) throw new Error(`Auditul buletinului de test a picat: ${a.reason}`)
    ballotBytes = JSON.stringify(prepared.ballot).length
    await options.onProgress?.(k + 1, iterations)
  }
  return {
    candidates: n,
    contests: sizes.length,
    iterations,
    encryptMs: timingStats(encrypt),
    verifyMs: timingStats(verify),
    auditMs: timingStats(audit),
    ballotBytes,
    totalMs: round(now() - started),
  }
}
