// npm run csca -w @evoting/backend -- --ml LISTA.ml --root RADACINA.cer [--country RO] [--out csca]
// Verifică o CSCA Master List (semnătura, până la rădăcina dată) și scrie certificatele CSCA ale unei
// țări încă valabile, câte un fișier PEM, în directorul dat. Așa au fost obținute certificatele României
// din csca/ (vezi csca/README.md).

import { X509Certificate } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { parseArgs } from 'node:util'
import { countryOf, describedPem, fingerprint256, readMasterList } from './master-list.js'

const { values } = parseArgs({
  options: { ml: { type: 'string' }, root: { type: 'string' }, country: { type: 'string', default: 'RO' }, out: { type: 'string', default: 'csca' } },
})
if (!values.ml || !values.root) {
  console.error('Folosire: --ml LISTA.ml --root RADACINA.cer [--country RO] [--out csca]')
  process.exit(1)
}
const country = values.country!.toUpperCase()
const ml = readMasterList(readFileSync(values.ml), [new X509Certificate(readFileSync(values.root))])
console.log(`Lista e validă: semnată de ${ml.signer.subject.replace(/\n/g, ', ')}`)
console.log(`  emis de ${ml.root.subject.replace(/\n/g, ', ')}; ${ml.certificates.length} certificate în listă`)
const now = new Date()
const all = ml.certificates.filter((c) => countryOf(c) === country)
// certificatele expirate nu mai pot confirma nicio semnătură (Passive Authentication cere CSCA valabil)
const picked = all.filter((c) => new Date(c.validTo) > now)
if (all.length > picked.length) console.log(`${all.length - picked.length} certificate ${country} expirate, omise`)
if (picked.length === 0) {
  console.error(`Niciun certificat CSCA pentru ${country} în listă`)
  process.exit(1)
}
mkdirSync(values.out!, { recursive: true })
const source = `${basename(values.ml)}, semnată de ${ml.signer.subject.split('\n').find((l) => l.startsWith('CN=')) ?? ml.signer.subject} (verificat)`
for (const c of picked) {
  const file = join(values.out!, `${country}-${fingerprint256(c).slice(0, 12)}.pem`)
  writeFileSync(file, describedPem(c, source))
  console.log(`${file}: ${c.subject.replace(/\n/g, ', ')} (${c.validFrom} – ${c.validTo})`)
}
