// Măsurătorile din aplicație (ecranul „Măsurători”), rulate în Node: aceeași logică, alt dispozitiv.

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { runBallotBenchmark, timingStats } from '../src/index.js'

describe('măsurătorile de pe telefon', () => {
  it('statisticile: medie, mediană, p95, minim și maxim', () => {
    assert.deepEqual(timingStats([5, 1, 3, 2, 4]), { avg: 3, p50: 3, p95: 5, min: 1, max: 5 })
    assert.deepEqual(timingStats([]), { avg: 0, p50: 0, p95: 0, min: 0, max: 0 })
  })

  it('criptează, verifică și auditează buletine reale; progresul ajunge la total', { timeout: 60_000 }, async () => {
    const seen: number[] = []
    const r = await runBallotBenchmark({ candidates: 3, iterations: 4, onProgress: (done) => void seen.push(done) })
    assert.deepEqual(seen, [1, 2, 3, 4])
    assert.equal(r.iterations, 4)
    assert.ok(r.encryptMs.avg > 0 && r.verifyMs.avg > 0 && r.auditMs.avg > 0)
    assert.ok(r.encryptMs.min <= r.encryptMs.p50 && r.encryptMs.p50 <= r.encryptMs.max)
    assert.ok(r.ballotBytes > 1000)
  })

  it('și cu două scrutine pe buletin', { timeout: 60_000 }, async () => {
    const r = await runBallotBenchmark({ contests: [3, 2], iterations: 2 })
    assert.deepEqual([r.candidates, r.contests], [5, 2])
  })
})
