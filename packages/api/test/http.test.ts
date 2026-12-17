// Clientul HTTP: timeout-ul explicit (o cerere fără răspuns e abandonată cu codul TIMEOUT, nu așteaptă oricât) și
// codul stabil din erorile serverului.

import assert from 'node:assert/strict'
import { createServer, type Server } from 'node:http'
import { after, before, describe, it } from 'node:test'
import { ApiError, createHttpClient, DEFAULT_TIMEOUT_MS } from '../src/index.js'

describe('clientul HTTP', () => {
  let server: Server
  let url: string
  before(async () => {
    server = createServer((req, res) => {
      if (req.url === '/health') {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ ok: true }))
      } else if (req.url === '/elections') {
        // nu răspunde niciodată (rețeaua căzută pe drum)
      } else if (req.url === '/elections/lent') {
        // antetul vine, corpul nu: timeout-ul acoperă și citirea lui
        res.writeHead(200, { 'content-type': 'application/json' })
        res.write('{"id":')
      } else {
        res.writeHead(400, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ statusCode: 400, message: 'Passive Authentication a eșuat', code: 'PA_DSC_REVOKED' }))
      }
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    url = `http://127.0.0.1:${(server.address() as { port: number }).port}`
  })
  after(() => {
    server.closeAllConnections()
    return new Promise<void>((resolve) => server.close(() => resolve()))
  })

  it('o cerere fără răspuns e abandonată după timeout, cu codul TIMEOUT; implicit 30 de secunde', async () => {
    assert.equal(DEFAULT_TIMEOUT_MS, 30_000)
    const api = createHttpClient(url, { timeoutMs: 200 })
    assert.equal((await api.health()).ok, true)
    const started = Date.now()
    await assert.rejects(api.listElections(), (err: unknown) => {
      assert.ok(err instanceof ApiError)
      assert.equal(err.status, 0)
      assert.equal(err.code, 'TIMEOUT')
      assert.match(err.message, /nu a răspuns în 0 de secunde/)
      return true
    })
    assert.ok(Date.now() - started < 5_000)
    await assert.rejects(api.getElection('lent'), (err: unknown) => err instanceof ApiError && err.code === 'TIMEOUT')
  })

  it('erorile serverului păstrează codul stabil', async () => {
    const api = createHttpClient(url, { timeoutMs: 2_000 })
    await assert.rejects(api.getElection('altceva'), (err: unknown) => err instanceof ApiError && err.status === 400 && err.code === 'PA_DSC_REVOKED')
  })
})
