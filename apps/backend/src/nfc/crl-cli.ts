// npm run crl -w @evoting/backend -- [--csca DIR]... [--out DIR] [--force]
// Descarcă listele de revocare (CRL) din punctele de distribuție ale certificatelor CSCA de încredere (cele incluse în
// csca/, plus CSCA_DIR și fiecare --csca) și le păstrează în cache, în primul director din CRL_DIR sau în apps/backend/crl/. Un CRL din
// cache încă valabil nu se mai descarcă (decât cu --force); un CRL descărcat se păstrează doar dacă e semnat de un
// CSCA de încredere și nu e mai vechi decât cel din cache. Serverul pornit le recitește singur în cel mult o oră.
// Codul de ieșire: 0 dacă toate CRL-urile sunt la zi (descărcate sau în cache), 1 altfel.

import type { X509Certificate } from 'node:crypto'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { crlDistributionPoints, downloadCrls } from './crl.js'
import { BUNDLED_CRL_DIR, BUNDLED_CSCA_DIR, loadTrustStore } from './passive-auth.service.js'

const { values } = parseArgs({
  options: {
    csca: { type: 'string', multiple: true, default: [] },
    out: { type: 'string' },
    force: { type: 'boolean', default: false },
  },
})

const dirs = [BUNDLED_CSCA_DIR, ...(process.env.CSCA_DIR ? [process.env.CSCA_DIR] : []), ...values.csca!]
const trustStore: X509Certificate[] = []
for (const dir of dirs) {
  try {
    trustStore.push(...(await loadTrustStore(dir)))
  } catch (err) {
    console.error(`Nu am putut citi ${dir}: ${(err as Error).message}`)
    process.exit(1)
  }
}
// CRL_DIR poate avea mai multe directoare, despărțite prin virgulă: se scrie în primul
const out = resolve(values.out ?? (process.env.CRL_DIR?.split(',')[0].trim() || BUNDLED_CRL_DIR))
const withPoints = trustStore.filter((c) => crlDistributionPoints(c).length > 0)
console.log(`${trustStore.length} certificate CSCA, ${withPoints.length} cu punct de distribuție HTTP pentru CRL; cache: ${out}`)
if (withPoints.length === 0) {
  console.log('Niciun punct de distribuție: nu e nimic de descărcat.')
  process.exit(0)
}

const day = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : '–')
const results = await downloadCrls(trustStore, out, { force: values.force })
for (const r of results) {
  const crl = r.crl ? `${r.crl.issuerText}, din ${day(r.crl.thisUpdate)}, valabil până la ${day(r.crl.nextUpdate)}, ${r.crl.revoked.size} revocate` : ''
  if (r.status === 'downloaded') console.log(`descărcat  ${r.url}\n           ${crl} → ${r.file}`)
  else if (r.status === 'cached') console.log(`din cache  ${r.url}\n           ${crl}`)
  else console.log(`EȘUAT      ${r.url}: ${r.reason}${r.crl ? `\n           rămâne cel din cache: ${crl}` : '\n           niciun CRL în cache'}`)
}
const failed = results.filter((r) => r.status === 'failed')
if (failed.length) {
  console.error(`${failed.length} din ${results.length} CRL-uri nu au putut fi actualizate.`)
  process.exit(1)
}
