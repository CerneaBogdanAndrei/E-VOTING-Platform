// Generează PKI-ul de test: node dist/src/nfc/test-pki-cli.js [director]
// Apoi pornește serverul cu CSCA_DIR=<director>/csca ca să accepte cipurile de test (și CRL_DIR=<director>/crl,
// pentru CRL-ul lui, fără nicio revocare, valabil un an).

import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { createTestPki, issueTestCrl, saveTestPki } from './test-pki.js'

const dir = resolve(process.argv[2] ?? 'pki')
const pki = await createTestPki()
await saveTestPki(pki, dir)
await mkdir(join(dir, 'crl'), { recursive: true })
await writeFile(join(dir, 'crl', 'test-csca.crl'), await issueTestCrl(pki, { days: 365 }))
console.log(`PKI de test creat în ${dir}`)
console.log(`  CSCA: ${dir}/csca/test-csca.pem  →  CSCA_DIR=${dir}/csca`)
console.log(`  CRL (fără revocări, valabil un an): ${dir}/crl/test-csca.crl  →  CRL_DIR=${dir}/crl`)
console.log(`  DSC (cheie privată, doar pentru simulator): ${dir}/test-dsc.json`)
