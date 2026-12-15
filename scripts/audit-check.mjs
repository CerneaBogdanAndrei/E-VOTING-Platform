// Verificarea dependențelor (npm audit) pentru proiect și pentru aplicația mobilă, care are instalarea ei.
// Pică la orice problemă gravă (high sau critical) din dependențele de producție, în afară de excepțiile de
// mai jos: fiecare are motivul și o dată-limită, după care pică și ea (ca să nu rămână uitată).
//
//   npm run audit:check          (din rădăcină; CI-ul îl rulează la fiecare push)

import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'

/** Excepții acceptate până la actualizarea la Expo SDK 58 (planul: docs/ANALIZA.md, punctul 28). */
const EXCEPTIONS = {
  'GHSA-qr28-fpjm-wq7f': {
    until: '2027-03-31',
    why: 'decode-uri-component 0.2 din expo-router 57 (prin query-string 7): o adresă profundă (deep link) malformată poate bloca aplicația pe telefonul care o deschide. Varianta reparată (0.5.1) e doar ESM și nu merge cu query-string 7; o aduce expo-router 58.',
  },
  'GHSA-mrhx-c7xc-m3w5': {
    until: '2027-03-31',
    why: 'zod 3 din @expo/cli, unealta de build: rulează doar la construirea APK-ului, cu fișierele proiectului, nu ajunge în aplicație. Reparat în @expo/cli din Expo SDK 58.',
  },
}

const SERIOUS = new Set(['high', 'critical'])
const today = new Date().toISOString().slice(0, 10)
let failed = false

for (const dir of ['.', 'apps/mobile']) {
  if (!existsSync(`${dir}/node_modules`)) {
    console.log(`${dir}: dependențele nu sunt instalate (npm ci), sărit`)
    continue
  }
  // pe Windows, npm e un .cmd și pornește doar printr-un shell (comanda e fixă, fără date din afară)
  const run =
    process.platform === 'win32'
      ? spawnSync('npm audit --omit=dev --json', { cwd: dir, encoding: 'utf8', shell: true })
      : spawnSync('npm', ['audit', '--omit=dev', '--json'], { cwd: dir, encoding: 'utf8' })
  let report
  try {
    report = JSON.parse(run.stdout)
  } catch {
    console.error(`${dir}: npm audit nu a întors JSON (${run.stderr.trim().slice(0, 300)})`)
    failed = true
    continue
  }
  const advisories = new Map()
  for (const vulnerability of Object.values(report.vulnerabilities ?? {})) {
    for (const via of vulnerability.via) {
      if (typeof via === 'string' || !SERIOUS.has(via.severity)) continue
      const id = via.url?.split('/').pop() ?? via.title
      advisories.set(id, via)
    }
  }
  const counts = report.metadata?.vulnerabilities ?? {}
  console.log(`${dir}: ${counts.critical ?? 0} critice, ${counts.high ?? 0} grave, ${counts.moderate ?? 0} moderate`)
  for (const [id, via] of advisories) {
    const exception = EXCEPTIONS[id]
    if (exception && today <= exception.until) {
      console.log(`  acceptat până la ${exception.until}: ${id} ${via.name} (${via.severity}): ${exception.why}`)
    } else {
      console.error(`  ${exception ? 'EXCEPȚIE EXPIRATĂ' : 'NEREZOLVAT'}: ${id} ${via.name} ${via.range} (${via.severity}): ${via.title}`)
      failed = true
    }
  }
}

if (failed) {
  console.error('\nDependențe cu probleme grave: actualizează-le (npm update <pachet>) sau, dacă nu se poate încă, adaugă o excepție motivată.')
  process.exit(1)
}
console.log('\nNicio problemă gravă nerezolvată în dependențele de producție.')
