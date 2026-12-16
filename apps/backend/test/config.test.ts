// Configurarea din mediu: în producție, SESSION_SECRET și CORS_ORIGINS sunt obligatorii (fără ele serverul
// ar porni nesigur: sesiuni pierdute la repornire, orice site ar putea chema API-ul). Fără bază de date.

import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { describe, it } from 'node:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadConfig } from '../src/config.js'
import { PassiveAuthService } from '../src/nfc/passive-auth.service.js'
import { createTestPki, saveTestPki } from '../src/nfc/test-pki.js'

const base = {
  DATABASE_URL: 'postgres://evoting:evoting@localhost:5432/evoting',
  CNP_HMAC_KEY: randomBytes(32).toString('hex'),
  ADMIN_TOKEN: randomBytes(24).toString('hex'),
}
const registrarSecret = randomBytes(32).toString('hex')

describe('backend: configurarea', () => {
  it('în dezvoltare, SESSION_SECRET și CORS_ORIGINS au valori implicite', () => {
    const config = loadConfig({ ...base })
    assert.equal(config.corsOrigins, true)
    assert.match(config.sessionSecret, /^[0-9a-f]{64}$/)
  })

  it('în producție, lipsa lor oprește pornirea, cu numele variabilelor', () => {
    assert.throws(() => loadConfig({ ...base, NODE_ENV: 'production', REGISTRAR_SECRET_KEY: registrarSecret }), /obligatorii: SESSION_SECRET .*CORS_ORIGINS/)
    assert.throws(
      () => loadConfig({ ...base, NODE_ENV: 'production', REGISTRAR_SECRET_KEY: registrarSecret, SESSION_SECRET: 'x'.repeat(64) }),
      /obligatorii: CORS_ORIGINS/,
    )
  })

  it('în producție, cu ele date, pornește; autoritatea de înregistrare nu are nevoie de SESSION_SECRET', () => {
    const config = loadConfig({
      ...base,
      NODE_ENV: 'production',
      REGISTRAR_SECRET_KEY: registrarSecret,
      SESSION_SECRET: 'a'.repeat(64),
      CORS_ORIGINS: 'https://vot.example.ro, https://localhost',
    })
    assert.deepEqual(config.corsOrigins, ['https://vot.example.ro', 'https://localhost'])
    assert.equal(config.sessionSecret, 'a'.repeat(64))
    const registrar = loadConfig({
      ...base,
      NODE_ENV: 'production',
      EVOTING_ROLE: 'registrar',
      REGISTRAR_SECRET_KEY: registrarSecret,
      CORS_ORIGINS: 'https://localhost',
    })
    assert.equal(registrar.role, 'registrar')
  })

  it('în producție, PKI-ul de test (cipurile simulate) cere ALLOW_TEST_PKI=true, pus explicit', () => {
    const prod = { ...base, NODE_ENV: 'production', REGISTRAR_SECRET_KEY: registrarSecret, SESSION_SECRET: 'a'.repeat(64), CORS_ORIGINS: 'https://localhost' }
    assert.equal(loadConfig(prod).allowTestPki, false)
    assert.throws(() => loadConfig({ ...prod, GENERATE_TEST_PKI: 'true' }), /ALLOW_TEST_PKI=true/)
    assert.equal(loadConfig({ ...prod, GENERATE_TEST_PKI: 'true', ALLOW_TEST_PKI: 'true' }).allowTestPki, true)
    // în dezvoltare, cipurile de test merg fără nicio setare (testele și serverul pornit local)
    assert.equal(loadConfig({ ...base }).allowTestPki, true)
  })

  it('CSCA-ul de test rămas în CSCA_DIR (de exemplu într-un volum vechi) oprește pornirea în producție', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'evoting-csca-'))
    try {
      await saveTestPki(await createTestPki(), dir)
      const config = { ...loadConfig({ ...base }), cscaDir: join(dir, 'csca') }
      await assert.rejects(new PassiveAuthService({ ...config, allowTestPki: false }).onModuleInit(), /CSCA-ul de test/)
      await new PassiveAuthService({ ...config, allowTestPki: true }).onModuleInit()
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})
