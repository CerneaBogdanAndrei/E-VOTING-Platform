// Versiunile: compararea, compatibilitatea aplicației cu serverul (versiunea minimă, protocolul) și link-ul fix al APK-ului.

import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { appCompatibility, compareVersions, LATEST_APK_URL, PROTOCOL_VERSION } from '../src/index.js'

describe('versiunile aplicației și ale serverului', () => {
  it('compararea MAJOR.MINOR.PATCH (numeric, nu ca text)', () => {
    assert.ok(compareVersions('1.0.0', '1.0.1') < 0)
    assert.ok(compareVersions('1.10.0', '1.9.9') > 0)
    assert.equal(compareVersions('2.0.0', '2.0.0'), 0)
    assert.ok(compareVersions('nevalid', '0.0.1') < 0)
  })

  it('aplicația sub versiunea minimă sau un protocol mai nou: „Actualizează aplicația”', () => {
    assert.deepEqual(appCompatibility('1.0.0', { minAppVersion: '1.0.0', protocolVersion: PROTOCOL_VERSION }), { ok: true })
    const old = appCompatibility('1.0.0', { minAppVersion: '1.2.0', protocolVersion: PROTOCOL_VERSION })
    assert.equal(old.ok, false)
    assert.equal(!old.ok && old.reason, 'old-app')
    assert.match(!old.ok ? old.text : '', /cel puțin versiunea 1\.2\.0/)
    const newer = appCompatibility('1.5.0', { minAppVersion: '1.0.0', protocolVersion: PROTOCOL_VERSION + 1 })
    assert.equal(!newer.ok && newer.reason, 'protocol')
    // un server mai vechi (fără câmpurile noi) nu blochează aplicația
    assert.deepEqual(appCompatibility('1.0.0', {}), { ok: true })
    assert.equal(LATEST_APK_URL, 'https://github.com/CerneaBogdanAndrei/E-VOTING-Platform/releases/latest/download/vot-verificabil.apk')
  })
})
