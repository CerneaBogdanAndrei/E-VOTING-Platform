import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { checkCnp, cnpBirthDate, generateCnp, parseCnpList, parseCnpRows } from '../src/index.js'

describe('CNP', () => {
  it('validează cifra de control și data', () => {
    assert.deepEqual(checkCnp('1960101400011'), { ok: true })
    assert.equal(checkCnp('1960101400017').ok, false)
    assert.equal(checkCnp('1961301400011').ok, false)
  })

  it('data nașterii din CNP, cu secolul din prima cifră', () => {
    assert.equal(cnpBirthDate('1960101400011'), '1996-01-01')
    assert.equal(cnpBirthDate('5040312170018'), '2004-03-12')
    assert.equal(cnpBirthDate('1960101400017'), null)
  })

  it('respinge formatul, prima cifră și județul greșite', () => {
    assert.equal(checkCnp('123').ok, false)
    assert.equal(checkCnp('0960101400011').ok, false)
    assert.equal(checkCnp('1960101990011').ok, false)
  })

  it('generatorul produce doar CNP-uri valide', () => {
    let seed = 1
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 200; i++) assert.ok(checkCnp(generateCnp(rand)).ok)
  })

  it('lista CSV: antetul, coloanele, ghilimelele, CRLF și liniile greșite (cu numărul lor)', () => {
    const csv = ['cnp;nume', '"1960101400011";Ana', '', '5040312170018,Bogdan', '1960101400017', 'cnp'].join('\r\n')
    assert.deepEqual(parseCnpList(csv), {
      valid: ['1960101400011', '5040312170018'],
      invalid: [
        { line: 5, value: '1960101400017' },
        { line: 6, value: 'cnp' },
      ],
    })
    assert.deepEqual(parseCnpList(''), { valid: [], invalid: [] })
    // aceleași CNP-uri, cu linia lor din fișier (pentru lista celor care au votat electronic)
    assert.deepEqual(parseCnpRows(csv).rows, [
      { line: 2, cnp: '1960101400011' },
      { line: 4, cnp: '5040312170018' },
    ])
  })
})
