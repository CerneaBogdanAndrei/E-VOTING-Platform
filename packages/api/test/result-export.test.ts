// „Export rezultate” (panoul comisiei): JSON și CSV din pachetul de audit al unui scrutin numărat, plus versiunile din
// /health ale serverului integrat.

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildResultExport, createMockBackend, PROTOCOL_VERSION, resultExportCsv, resultExportFileName, resultExportJson, VERSION } from '../src/index.js'

describe('exportul rezultatului', () => {
  it('JSON: metadatele, voturile și procentele fiecărei opțiuni, hash-ul registrului; nimic despre alegători', async () => {
    const { client } = createMockBackend({ latency: false, seedVoters: { open: 1, tallied: 6 } })
    const tallied = (await client.listElections()).find((e) => e.status === 'tallied')!
    const bundle = await client.getAuditBundle(tallied.id)
    const x = buildResultExport(bundle, new Date('2026-12-17T10:00:00Z'))
    assert.equal(x.format, 'evoting-result/v1')
    assert.equal(x.exportedAt, '2026-12-17T10:00:00.000Z')
    assert.equal(x.election.id, tallied.id)
    assert.equal(x.election.protocolVersion, 2)
    assert.equal(x.result?.totalBallots, bundle.result!.totalBallots)
    assert.deepEqual(x.board, { seq: bundle.head.seq, head: bundle.head.hash })
    for (const c of x.contests) {
      const votes = c.options.reduce((sum, o) => sum + o.votes, 0)
      assert.equal(votes, x.result!.totalBallots, 'fiecare buletin numărat are o alegere în fiecare scrutin de pe buletin')
      const percents = c.options.reduce((sum, o) => sum + o.percent, 0)
      assert.ok(Math.abs(percents - 100) < 0.05, `procentele însumează ${percents}`)
    }
    const json = resultExportJson(x)
    assert.deepEqual(JSON.parse(json), x)
    // nimic despre alegători: niciun credential de pe registru nu apare în fișier
    for (const entry of bundle.board) assert.ok(!json.includes(entry.credentialPubkey))
    assert.equal(resultExportFileName(tallied.id, 'json'), `rezultat-${tallied.id}.json`)
  })

  it('CSV: BOM, rânduri CRLF, metadatele apoi rezultatul; virgulele și ghilimelele din nume sunt citate', async () => {
    const { client } = createMockBackend({ latency: false, seedVoters: { open: 1, tallied: 4 } })
    const tallied = (await client.listElections()).find((e) => e.status === 'tallied')!
    const bundle = await client.getAuditBundle(tallied.id)
    const named = {
      ...bundle,
      election: {
        ...bundle.election,
        title: 'Consiliul „Facultății”, 2026',
        candidates: bundle.election.candidates.map((c, i) => (i === 0 ? { ...c, name: 'Pop, "Ana"' } : c)),
      },
      timestamp: { tsaUrl: 'https://freetsa.org/tsr', genTime: '2026-12-17T09:00:00Z', boardSeq: bundle.head.seq, boardHead: bundle.head.hash, token: 'AA==' },
    }
    const csv = resultExportCsv(buildResultExport(named))
    assert.ok(csv.startsWith('\uFEFFcamp,valoare\r\n'))
    assert.ok(csv.endsWith('\r\n'))
    const lines = csv.slice(1).split('\r\n')
    assert.ok(lines.includes('titlu,"Consiliul „Facultății”, 2026"'))
    assert.ok(lines.includes(`registru_hash,${bundle.head.hash}`))
    assert.ok(lines.includes('marca_timp_ora,2026-12-17T09:00:00Z'))
    const header = lines.indexOf('scrutin,optiune,tip,voturi,procent')
    assert.ok(header > 0 && lines[header - 1] === '', 'un rând gol desparte metadatele de rezultat')
    assert.match(lines[header + 1], /^[^,]+,"Pop, ""Ana""",candidat,\d+,\d+\.\d{2}$/)
    const optionRows = lines.slice(header + 1).filter(Boolean)
    assert.equal(optionRows.length, bundle.election.candidates.length)
  })

  it('/health al serverului integrat: protocolul și versiunea proiectului', async () => {
    const { client } = createMockBackend({ latency: false, seedVoters: { open: 1, tallied: 1 } })
    const h = await client.health()
    assert.equal(h.ok, true)
    assert.equal(h.protocolVersion, PROTOCOL_VERSION)
    assert.equal(h.serverVersion, VERSION)
    assert.match(h.minAppVersion, /^\d+\.\d+\.\d+$/)
  })
})
