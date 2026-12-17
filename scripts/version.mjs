#!/usr/bin/env node
// Versiunea proiectului, una singură pentru toate componentele: package.json-urile (rădăcina, pachetele,
// aplicațiile, uneltele), aplicația mobilă (package.json și app.json) și cele două package-lock.json.
//
//   node scripts/version.mjs                  afișează versiunea și verifică că e aceeași peste tot
//   node scripts/version.mjs check [--tag vX.Y.Z]   la fel; cu --tag, cere ca tag-ul să fie chiar versiunea
//   node scripts/version.mjs set X.Y.Z        schimbă versiunea peste tot (apoi CHANGELOG.md și un commit)
//
// Pe lângă fișierele JSON, constanta VERSION din packages/api/src/version.ts (serverul integrat o raportează la /health).
//
// La aplicația Android, versionCode se calculează din versiune (apps/mobile/scripts/version-code.js).

import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(import.meta.url)
const { versionCode } = require(join(root, 'apps/mobile/scripts/version-code.js'))

const SEMVER = /^\d+\.\d+\.\d+$/
const read = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'))
const write = (rel, data) => writeFileSync(join(root, rel), JSON.stringify(data, null, 2) + '\n')

const rootPkg = read('package.json')
const packageFiles = ['package.json', ...rootPkg.workspaces.map((w) => `${w}/package.json`), 'apps/mobile/package.json']

/** Toate locurile în care apare versiunea: [fișier, descriere, citire, scriere]. */
function places() {
  const list = []
  for (const file of packageFiles) {
    list.push({ file, what: 'version', get: (d) => d.version, set: (d, v) => (d.version = v) })
  }
  list.push({ file: 'apps/mobile/app.json', what: 'expo.version', get: (d) => d.expo.version, set: (d, v) => (d.expo.version = v) })
  const lock = read('package-lock.json')
  list.push({ file: 'package-lock.json', what: 'version', get: (d) => d.version, set: (d, v) => (d.version = v) })
  for (const key of ['', ...rootPkg.workspaces]) {
    if (!lock.packages[key]) continue
    list.push({ file: 'package-lock.json', what: `packages["${key}"]`, get: (d) => d.packages[key].version, set: (d, v) => (d.packages[key].version = v) })
  }
  list.push({ file: 'apps/mobile/package-lock.json', what: 'version', get: (d) => d.version, set: (d, v) => (d.version = v) })
  list.push({ file: 'apps/mobile/package-lock.json', what: 'packages[""]', get: (d) => d.packages[''].version, set: (d, v) => (d.packages[''].version = v) })
  return list
}

/** Fișierele sursă (nu JSON) cu versiunea, ca o constantă. */
const TEXT_PLACES = [{ file: 'packages/api/src/version.ts', pattern: /(export const VERSION = ')([^']*)(')/ }]

function check(tag) {
  const expected = rootPkg.version
  const wrong = []
  for (const p of places()) {
    const actual = p.get(read(p.file))
    if (actual !== expected) wrong.push(`${p.file} (${p.what}): ${actual}`)
  }
  for (const t of TEXT_PLACES) {
    const actual = readFileSync(join(root, t.file), 'utf8').match(t.pattern)?.[2]
    if (actual !== expected) wrong.push(`${t.file} (VERSION): ${actual ?? 'lipsă'}`)
  }
  if (!SEMVER.test(expected)) wrong.push(`package.json: „${expected}” nu e de forma MAJOR.MINOR.PATCH`)
  if (tag !== undefined && tag !== `v${expected}`) wrong.push(`tag-ul „${tag}” nu corespunde versiunii v${expected}`)
  if (wrong.length) {
    console.error(`Versiunea proiectului e ${expected}, dar diferă în:\n  ${wrong.join('\n  ')}\nRepară cu: node scripts/version.mjs set ${expected}`)
    process.exit(1)
  }
  console.log(`Versiunea ${expected} (Android versionCode ${versionCode(expected)}), aceeași în ${places().length + TEXT_PLACES.length} locuri.`)
}

function set(version) {
  if (!SEMVER.test(version ?? '')) {
    console.error('Folosire: node scripts/version.mjs set MAJOR.MINOR.PATCH')
    process.exit(1)
  }
  versionCode(version) // aceleași limite ca la Android
  const byFile = new Map()
  for (const p of places()) {
    const data = byFile.get(p.file) ?? read(p.file)
    p.set(data, version)
    byFile.set(p.file, data)
  }
  for (const [file, data] of byFile) {
    // app.json e formatat de prettier (listele scurte pe un rând): se schimbă doar valoarea, nu tot fișierul
    if (file === 'apps/mobile/app.json') {
      const text = readFileSync(join(root, file), 'utf8')
      writeFileSync(join(root, file), text.replace(/("version":\s*")[^"]*(")/, `$1${version}$2`))
    } else write(file, data)
  }
  for (const t of TEXT_PLACES) {
    const text = readFileSync(join(root, t.file), 'utf8')
    if (!t.pattern.test(text)) throw new Error(`${t.file}: constanta VERSION lipsește`)
    writeFileSync(join(root, t.file), text.replace(t.pattern, `$1${version}$3`))
  }
  console.log(`Versiunea e acum ${version} în ${byFile.size + TEXT_PLACES.length} fișiere. Adaugă intrarea în CHANGELOG.md, apoi commit și tag-ul v${version}.`)
}

const { positionals, values } = parseArgs({ allowPositionals: true, options: { tag: { type: 'string' } } })
const [command = 'check', arg] = positionals
if (command === 'check') check(values.tag)
else if (command === 'set') set(arg)
else {
  console.error(`comandă necunoscută: ${command} (check sau set)`)
  process.exit(1)
}
