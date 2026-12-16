#!/usr/bin/env node
// Notele unei versiuni din CHANGELOG.md (formatul Keep a Changelog), pentru Release-ul de pe GitHub.
//
//   node scripts/changelog.mjs section 1.0.0   tipărește secțiunea „## [1.0.0] - AAAA-LL-ZZ”, fără titlu
//   node scripts/changelog.mjs check           verifică formatul: titluri, date, legăturile de la final
//
// Pică dacă versiunea nu are secțiune sau dacă secțiunea e goală: o versiune nu se lansează fără note.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const file = join(dirname(fileURLToPath(import.meta.url)), '..', 'CHANGELOG.md')
const text = readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
const HEADING = /^## \[(Unreleased|\d+\.\d+\.\d+)\](?: - (\d{4}-\d{2}-\d{2}))?$/gm

function sections() {
  const found = []
  for (const m of text.matchAll(HEADING)) found.push({ version: m[1], date: m[2] ?? null, start: m.index, bodyStart: m.index + m[0].length })
  return found.map((s, i) => {
    const end = i + 1 < found.length ? found[i + 1].start : text.search(/^\[[^\]]+\]: /m) === -1 ? text.length : text.search(/^\[[^\]]+\]: /m)
    return { ...s, body: text.slice(s.bodyStart, Math.max(s.bodyStart, end)).trim() }
  })
}

function fail(message) {
  console.error(message)
  process.exit(1)
}

const [command, version] = process.argv.slice(2)
if (command === 'section') {
  const s = sections().find((x) => x.version === version) ?? fail(`CHANGELOG.md nu are secțiunea „## [${version}] - AAAA-LL-ZZ”`)
  if (!s.date) fail(`Secțiunea ${version} din CHANGELOG.md nu are data lansării`)
  if (!s.body) fail(`Secțiunea ${version} din CHANGELOG.md e goală`)
  console.log(s.body)
} else if (command === 'check') {
  const all = sections()
  if (all.length === 0) fail('CHANGELOG.md nu are nicio secțiune de versiune')
  for (const s of all) if (s.version !== 'Unreleased' && !s.date) fail(`Secțiunea ${s.version} nu are data lansării`)
  for (const s of all) if (!text.includes(`[${s.version}]: `)) fail(`Lipsește legătura „[${s.version}]: …” de la sfârșitul fișierului`)
  console.log(`CHANGELOG.md: ${all.map((s) => s.version).join(', ')}`)
} else fail('Folosire: node scripts/changelog.mjs section X.Y.Z | check')
