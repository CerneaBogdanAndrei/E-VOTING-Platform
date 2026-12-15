// Configurarea din mediu: în producție, SESSION_SECRET și CORS_ORIGINS sunt obligatorii (fără ele serverul
// ar porni nesigur: sesiuni pierdute la repornire, orice site ar putea chema API-ul). Fără bază de date.

import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { describe, it } from 'node:test'
import { loadConfig } from '../src/config.js'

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
})
