// Ajutoare pentru testele end-to-end: baza de test (o golește!), pornirea serverului
// pe un port liber și clienți API cu și fără token de comisie.

import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { mkdtemp, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import pg from 'pg'
import { ApiError, createHttpClient, type ApiClient, type CreateElectionInput } from '@evoting/api'
import { createTestTsa, type TestTsa } from '@evoting/api/timestamp/test-tsa'
import { credentialPublicKey } from '@evoting/crypto'
import { createApp } from '../src/app.js'
import type { AppConfig } from '../src/config.js'
import { PassiveAuthService } from '../src/nfc/passive-auth.service.js'
import { createTestPki, type TestPki } from '../src/nfc/test-pki.js'

export const TEST_DB = process.env.TEST_DATABASE_URL ?? 'postgres://evoting:evoting@localhost:5432/evoting_test'

export async function databaseAvailable(): Promise<boolean> {
  const client = new pg.Client({ connectionString: TEST_DB })
  try {
    await client.connect()
    await client.end()
    return true
  } catch {
    return false
  }
}

/** Golește schema bazei de test (migrările o recreează la pornirea aplicației). */
export async function resetDatabase() {
  const client = new pg.Client({ connectionString: TEST_DB })
  await client.connect()
  await client.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public')
  await client.end()
}

export async function sql<T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, values?: unknown[]) {
  const client = new pg.Client({ connectionString: TEST_DB })
  await client.connect()
  try {
    return await client.query<T>(text, values)
  } finally {
    await client.end()
  }
}

export interface TestServer {
  url: string
  api: ApiClient
  /** Clientul fără token de comisie. */
  anonymous: ApiClient
  /** Un client cu alt token de comisie (de exemplu al unui membru). */
  as(token: string): ApiClient
  config: AppConfig
  pki: TestPki
  /** Recitește CRL-urile din `config.crlDirs` (un director temporar, gol la pornire). */
  reloadCrls(): Promise<unknown>
  close(): Promise<void>
}

export const ADMIN_TOKEN = 'token-comisie-de-test-1234'

/** Cheia autorității de înregistrare a testelor (aceeași pentru toate serverele pornite în teste). */
export const REGISTRAR_SECRET = randomBytes(32).toString('hex')
export const REGISTRAR_PUBLIC = credentialPublicKey(REGISTRAR_SECRET)

export async function startServer(overrides: Partial<AppConfig> = {}): Promise<TestServer> {
  const pki = await createTestPki()
  const dir = await mkdtemp(join(tmpdir(), 'evoting-csca-'))
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, 'test-csca.pem'), pki.cscaCertPem)
  const crlDir = await mkdtemp(join(tmpdir(), 'evoting-crl-'))
  const config: AppConfig = {
    databaseUrl: TEST_DB,
    cnpHmacKey: randomBytes(32).toString('hex'),
    adminToken: ADMIN_TOKEN,
    sessionSecret: randomBytes(32).toString('hex'),
    cscaDir: dir,
    crlDirs: [crlDir],
    crlRequired: false,
    allowTestPki: true,
    port: 0,
    corsOrigins: true,
    rateLimit: false,
    sensitiveLimit: 30,
    autoCloseIntervalMs: 0,
    trustProxy: 0,
    production: false,
    role: 'all',
    registrarSecretKey: REGISTRAR_SECRET,
    registrarPublicKey: REGISTRAR_PUBLIC,
    ballotWorkers: 0,
    // fără autoritate de timp, ca testele să nu depindă de internet; testele mărcii pornesc una de test
    tsaUrl: null,
    // testele șterg datele de identitate imediat după rezultat
    purgeAfterHours: 0,
    adminSessionMinutes: 30,
    minAppVersion: '1.0.0',
    // o singură persoană în majoritatea testelor; confirmarea dublă are testele ei
    dualControl: false,
    ...overrides,
  }
  const app = await createApp(config, { logger: false })
  await app.listen(0, '127.0.0.1')
  const address = app.getHttpServer().address() as { port: number }
  const url = `http://127.0.0.1:${address.port}`
  return {
    url,
    api: createHttpClient(url, { adminCredential: config.adminToken }),
    anonymous: createHttpClient(url),
    as: (token) => createHttpClient(url, { adminCredential: token }),
    config,
    pki,
    reloadCrls: () => app.get(PassiveAuthService).loadRevocationLists(),
    close: () => app.close(),
  }
}

/** Pentru assert.rejects: eroarea e un ApiError cu codul dat (și, opțional, un mesaj care se potrivește). */
export const rejects = (status: number, pattern?: RegExp) => (err: unknown) => {
  assert.ok(err instanceof ApiError, String(err))
  assert.equal(err.status, status, err.message)
  if (pattern) assert.match(err.message, pattern)
  return true
}

const HOUR = 3600_000

/** Un scrutin de test, deschis de o oră și cu închiderea peste o zi, cu trei candidați și doi trustees. */
export const electionInput = (over: Partial<CreateElectionInput> = {}): CreateElectionInput => ({
  title: 'Consiliul Facultății – test',
  opensAt: new Date(Date.now() - HOUR).toISOString(),
  closesAt: new Date(Date.now() + 24 * HOUR).toISOString(),
  candidates: [
    { name: 'Ana', description: 'Calculatoare' },
    { name: 'Bogdan', description: 'Automatică' },
    { name: 'Corina', description: 'Electronică' },
  ],
  trustees: [{ name: 'Comisia' }, { name: 'Observatori' }],
  ...over,
})

/** Autoritatea de test pe un port local; `down` o face să răspundă cu 503 (indisponibilă). */
export async function startTestTsa(): Promise<{ tsa: TestTsa; url: string; server: Server; setDown(down: boolean): void }> {
  const tsa = await createTestTsa()
  let down = false
  const server = createServer((req, res) => {
    const chunks: Buffer[] = []
    req.on('data', (c: Buffer) => chunks.push(c))
    req.on('end', () => {
      if (down) {
        res.writeHead(503).end()
        return
      }
      tsa
        .respond(new Uint8Array(Buffer.concat(chunks)))
        .then((body) => res.writeHead(200, { 'Content-Type': 'application/timestamp-reply' }).end(Buffer.from(body)))
        .catch(() => res.writeHead(400).end())
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return { tsa, server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/tsr`, setDown: (d) => (down = d) }
}
