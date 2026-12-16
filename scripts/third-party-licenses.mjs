#!/usr/bin/env node
// Licențele componentelor terțe, generate din ce e instalat (node_modules) plus bibliotecile native Android și
// fonturile, care nu sunt pachete npm.
//
//   node scripts/third-party-licenses.mjs           scrie THIRD_PARTY_LICENSES.md și listele din aplicație și site
//   node scripts/third-party-licenses.mjs --check   pică dacă fișierele din repo nu mai corespund (în CI)
//
// Are nevoie de dependențele instalate la rădăcină (npm ci) și în aplicația mobilă (cd apps/mobile && npm ci).
// Site-ul, serverul și uneltele din linia de comandă: dependențele de producție (`dependencies`), recursiv.
// Aplicația mobilă: exact pachetele din bundle-ul ei, citite din harta sursă (source map) a unui
// `expo export --dump-sourcemap` (MOBILE_SOURCEMAP=<fișierul .map>; fără ea, scriptul face singur exportul).
// Așa nu intră în listă uneltele de build ale Expo, care nu ajung pe telefon. Pachetele proprii (@evoting/*)
// sunt sub licența proiectului (LICENSE, MIT).
//
// Fișiere generate (nu se editează de mână):
//   THIRD_PARTY_LICENSES.md                      tot: lista, notele de copyright, textele integrale
//   apps/mobile/src/lib/licente.generated.ts     ce conține aplicația (ecranul „Licențe”)
//   apps/web/src/lib/licente.generated.ts        ce conține site-ul (pagina „Despre”, secțiunea „Licențe”)

import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const check = process.argv.includes('--check')
const read = (p) => readFileSync(join(root, p), 'utf8').replace(/\r\n/g, '\n')

// ───────────── pachetele npm ─────────────

const TARGETS = {
  site: 'apps/web',
  server: 'apps/backend',
  cli: ['tools/trustee', 'tools/verifier'],
}
const TARGET_LABEL = { site: 'site', server: 'server', aplicatia: 'aplicația', cli: 'CLI' }

function findPackageDir(from, name) {
  let cur = from
  for (;;) {
    const dir = join(cur, 'node_modules', name)
    if (existsSync(join(dir, 'package.json'))) return dir
    const up = dirname(cur)
    if (up === cur) return null
    cur = up
  }
}

const normalizeLicense = (pkg) => {
  const l = pkg.license ?? pkg.licenses
  if (typeof l === 'string') return l
  if (Array.isArray(l)) return l.map((x) => (typeof x === 'string' ? x : x.type)).join(' OR ')
  if (l && typeof l === 'object' && l.type) return l.type
  return 'necunoscută'
}

const LICENSE_FILE = /^(licen[cs]e|copying|notice)(\.(md|txt|markdown|mit|bsd))?$/i

function licenseText(dir) {
  const files = readdirSync(dir).filter((f) => LICENSE_FILE.test(f) && !/^notice/i.test(f))
  files.sort()
  return files.length ? readFileSync(join(dir, files[0]), 'utf8').replace(/\r\n/g, '\n').trim() : null
}

/** Rândurile cu drepturile de autor din textul licenței (nota care trebuie păstrată, la MIT, BSD, ISC). */
function copyrightLines(text) {
  if (!text) return []
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^(copyright\b|\(c\)|©)/i.test(l) && /\d{4}|\(c\)|©/i.test(l) && l.length < 300)
  return [...new Set(lines)]
}

const packages = new Map() // cheie: nume@versiune
for (const [target, dirs] of Object.entries(TARGETS)) {
  for (const appDir of [dirs].flat()) {
    const manifest = JSON.parse(read(`${appDir}/package.json`))
    const seen = new Set()
    const visit = (from, name) => {
      if (name.startsWith('@evoting/')) {
        // pachetele proprii nu intră în listă, dar dependențele lor da
        const own = findPackageDir(from, name)
        if (own && !seen.has(own)) {
          seen.add(own)
          for (const dep of Object.keys(JSON.parse(readFileSync(join(own, 'package.json'), 'utf8')).dependencies ?? {})) visit(own, dep)
        }
        return
      }
      const dir = findPackageDir(from, name)
      if (!dir || seen.has(dir)) return
      seen.add(dir)
      const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
      const key = `${pkg.name}@${pkg.version}`
      const entry = packages.get(key) ?? {
        name: pkg.name,
        version: pkg.version,
        license: normalizeLicense(pkg),
        text: licenseText(dir),
        targets: new Set(),
      }
      entry.targets.add(target)
      packages.set(key, entry)
      for (const dep of Object.keys(pkg.dependencies ?? {})) visit(dir, dep)
    }
    for (const dep of Object.keys(manifest.dependencies ?? {})) visit(join(root, appDir), dep)
  }
}
/** Directoarele pachetelor npm din bundle-ul aplicației mobile, după harta sursă. */
function mobileBundlePackages() {
  let map = process.env.MOBILE_SOURCEMAP
  let tmp = null
  if (!map) {
    tmp = mkdtempSync(join(tmpdir(), 'evoting-licente-'))
    console.log('Construiesc bundle-ul aplicației (expo export), ca să aflu ce pachete conține…')
    const cli = join(root, 'apps/mobile/node_modules/expo/bin/cli')
    execFileSync(process.execPath, [cli, 'export', '--platform', 'android', '--dump-sourcemap', '--output-dir', tmp], {
      cwd: join(root, 'apps/mobile'),
      env: { ...process.env, EXPO_OFFLINE: '1', CI: '1' },
      stdio: 'ignore',
    })
    const js = join(tmp, '_expo/static/js/android')
    map = join(
      js,
      readdirSync(js).find((f) => f.endsWith('.map')),
    )
  }
  const sources = JSON.parse(readFileSync(map, 'utf8')).sources
  if (tmp) rmSync(tmp, { recursive: true, force: true })
  const dirs = new Set()
  for (const s of sources) {
    const i = s.lastIndexOf('node_modules/')
    if (i < 0) continue
    const parts = s.slice(i + 'node_modules/'.length).split('/')
    const rel = s.slice(0, i) + 'node_modules/' + (parts[0].startsWith('@') ? `${parts[0]}/${parts[1]}` : parts[0])
    // căile din hartă pornesc de la rădăcina proiectului Metro: aplicația sau monorepo-ul
    const dir = [join(root, 'apps/mobile', rel), join(root, rel)].find((d) => existsSync(join(d, 'package.json')))
    if (!dir) throw new Error(`Nu găsesc pachetul pentru ${s} (din harta sursă a aplicației)`)
    dirs.add(dir)
  }
  return dirs
}

for (const dir of mobileBundlePackages()) {
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
  const key = `${pkg.name}@${pkg.version}`
  const entry = packages.get(key) ?? { name: pkg.name, version: pkg.version, license: normalizeLicense(pkg), text: licenseText(dir), targets: new Set() }
  entry.targets.add('aplicatia')
  packages.set(key, entry)
}

const npm = [...packages.values()].sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version))

// ───────────── ce nu e în npm: bibliotecile native și fonturile ─────────────

const LGPL = read('licenses/LGPL-2.1.txt').trim()
const BOUNCY = read('licenses/BouncyCastle.txt').trim()
const OFL = read('apps/web/src/assets/fonts/OFL.txt').trim()

const native = [
  {
    name: 'JMRTD',
    version: '0.8.9',
    license: 'LGPL-2.1-or-later',
    copyright: 'Copyright (C) 2006 - 2018  The JMRTD team',
    url: 'https://jmrtd.org',
    use: 'citirea cipului CEI (ICAO 9303: PACE, DG1, SOD, Active și Chip Authentication), în modulul evoting-nfc',
  },
  {
    name: 'SCUBA (scuba-sc-android, scuba-smartcards)',
    version: '0.0.27',
    license: 'LGPL-2.1-or-later',
    copyright: 'Copyright (C) 2009-2026 The SCUBA team.',
    url: 'https://scuba.sourceforge.net',
    use: 'legătura dintre JMRTD și NFC-ul Android (IsoDep)',
  },
  {
    name: 'Bouncy Castle (bcprov-jdk18on)',
    version: '1.86',
    license: 'MIT (Bouncy Castle Licence)',
    copyright: 'Copyright (c) 2000-2026 The Legion of the Bouncy Castle Inc. (https://www.bouncycastle.org)',
    url: 'https://www.bouncycastle.org',
    use: 'criptografia folosită de JMRTD (curbe brainpool, ECDH pentru PACE)',
  },
  {
    name: 'Google ML Kit Text Recognition',
    version: '16.0.1',
    license: 'ML Kit Terms of Service',
    copyright: 'Google LLC',
    url: 'https://developers.google.com/ml-kit/terms',
    use: 'recunoașterea textului din zona MRZ, pe telefon, în modulul evoting-ocr',
  },
  {
    name: 'AndroidX, Kotlin, OkHttp, Fresco, Hermes și celelalte biblioteci aduse de React Native și Expo',
    version: '',
    license: 'Apache-2.0 / MIT',
    copyright: 'autorii fiecărei biblioteci',
    url: 'https://reactnative.dev',
    use: 'platforma aplicației Android',
  },
]

const fonts = {
  name: 'Atkinson Hyperlegible Next și Atkinson Hyperlegible Mono',
  license: 'OFL-1.1',
  copyright: copyrightLines(OFL),
  url: 'https://github.com/googlefonts/atkinson-hyperlegible-next',
  use: 'fonturile aplicației și ale site-ului',
}

// ───────────── textele standard, luate dintr-un pachet care le are ─────────────

/** Pentru fiecare licență din listă, textul ei integral, așa cum apare la primul pachet care îl are. */
function standardTexts(list) {
  const texts = new Map()
  for (const p of list) {
    if (!p.text || texts.has(p.license)) continue
    texts.set(p.license, { from: `${p.name}@${p.version}`, text: p.text })
  }
  return [...texts.entries()].sort(([a], [b]) => a.localeCompare(b))
}

// ───────────── THIRD_PARTY_LICENSES.md ─────────────

const projectLicense = read('LICENSE').trim()
const count = (target) => npm.filter((p) => p.targets.has(target)).length
const md = []
md.push('# Licențele componentelor terțe', '')
md.push(
  'Fișier generat de `node scripts/third-party-licenses.mjs`; nu se editează de mână (CI verifică să fie la zi). Proiectul însuși e sub licența MIT ([LICENSE](LICENSE)).',
  '',
)
md.push(
  `Conține: bibliotecile native ale aplicației Android, fonturile și ${npm.length} pachete npm folosite în producție (site ${count('site')}, server ${count('server')}, aplicația mobilă ${count('aplicatia')}, unelte CLI ${count('cli')}). La aplicația mobilă sunt exact pachetele din bundle-ul ei (după harta sursă); la celelalte, dependențele de producție declarate.`,
  '',
)
md.push('## 1. Bibliotecile native ale aplicației Android', '')
md.push('| Componentă | Versiune | Licență | Rol |', '| --- | --- | --- | --- |')
for (const n of native) md.push(`| [${n.name}](${n.url}) | ${n.version || '–'} | ${n.license} | ${n.use} |`)
md.push('')
md.push(
  '**JMRTD și SCUBA** sunt sub GNU Lesser General Public License, versiunea 2.1 sau, la alegere, orice versiune ulterioară. Aplicația le folosește nemodificate, ca biblioteci separate (dependențe Gradle), iar sursele lor sunt publice la adresele de mai sus. Textul integral al licenței e în secțiunea 5.',
  '',
)
md.push(
  '**ML Kit** e distribuit de Google în condițiile [ML Kit Terms of Service](https://developers.google.com/ml-kit/terms); modelul de recunoaștere rulează doar pe telefon, fără rețea.',
  '',
)
md.push('## 2. Fonturile', '')
md.push(`**${fonts.name}**, ${fonts.license}, în aplicație și pe site. ${fonts.copyright.join(' ')} Textul integral e în secțiunea 5.`, '')
md.push('## 3. Pachetele npm', '')
md.push('| Pachet | Versiune | Licență | Folosit în |', '| --- | --- | --- | --- |')
for (const p of npm) {
  md.push(
    `| ${p.name} | ${p.version} | ${p.license} | ${[...p.targets]
      .sort()
      .map((t) => TARGET_LABEL[t])
      .join(', ')} |`,
  )
}
md.push('')
md.push('## 4. Notele de drepturi de autor ale pachetelor npm', '')
md.push('Așa cum apar în fișierul de licență al fiecărui pachet. Textul licenței fiecăruia e cel standard, din secțiunea 5.', '')
for (const p of npm) {
  const lines = copyrightLines(p.text)
  md.push(
    `- **${p.name}@${p.version}** (${p.license}): ${lines.length ? lines.join(' / ') : p.text ? 'fără notă de copyright în fișierul de licență' : 'pachetul nu are fișier de licență'}`,
  )
}
md.push('')
md.push('## 5. Textele integrale ale licențelor', '')
md.push('### Licența proiectului (MIT)', '', '```', projectLicense, '```', '')
md.push('### GNU Lesser General Public License 2.1 (JMRTD, SCUBA)', '', '```', LGPL, '```', '')
md.push('### Bouncy Castle Licence', '', '```', BOUNCY, '```', '')
md.push('### SIL Open Font License 1.1 (fonturile Atkinson Hyperlegible)', '', '```', OFL, '```', '')
for (const [license, { from, text }] of standardTexts(npm)) {
  md.push(`### ${license}`, '', `Textul, așa cum apare la pachetul \`${from}\` (la celelalte pachete diferă doar nota de copyright, din secțiunea 4).`, '')
  md.push('```', text.replace(/```/g, "'''"), '```', '')
}
const markdown =
  md
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd() + '\n'

// ───────────── listele din aplicație și de pe site ─────────────

function uiModule(target, extra) {
  const list = npm
    .filter((p) => p.targets.has(target))
    .map((p) => ({ name: p.name, version: p.version, license: p.license, copyright: copyrightLines(p.text) }))
  const texts = Object.fromEntries(standardTexts(npm.filter((p) => p.targets.has(target))).map(([license, { text }]) => [license, text]))
  const data = {
    project: projectLicense,
    native: extra.native,
    fonts: { ...fonts, text: OFL },
    lgpl: extra.lgpl ? LGPL : null,
    bouncyCastle: extra.lgpl ? BOUNCY : null,
    packages: list,
    texts,
  }
  return `// Fișier generat de scripts/third-party-licenses.mjs; nu se editează de mână.
// Licențele componentelor conținute de ${target === 'site' ? 'site' : 'aplicația mobilă'} (lista completă: THIRD_PARTY_LICENSES.md).

export interface ThirdPartyPackage {
  name: string
  version: string
  license: string
  copyright: string[]
}

export interface NativeComponent {
  name: string
  version: string
  license: string
  copyright: string
  url: string
  use: string
}

export interface Licenses {
  /** Licența proiectului (MIT). */
  project: string
  native: NativeComponent[]
  fonts: { name: string; license: string; copyright: string[]; url: string; use: string; text: string }
  /** LGPL-2.1 (JMRTD, SCUBA), doar în aplicația mobilă. */
  lgpl: string | null
  bouncyCastle: string | null
  packages: ThirdPartyPackage[]
  /** Textul integral al fiecărei licențe din listă, după identificatorul ei. */
  texts: Record<string, string>
}

export const LICENSES: Licenses = ${JSON.stringify(data, null, 2)}
`
}

const outputs = {
  'THIRD_PARTY_LICENSES.md': markdown,
  'apps/mobile/src/lib/licente.generated.ts': uiModule('aplicatia', { native, lgpl: true }),
  'apps/web/src/lib/licente.generated.ts': uiModule('site', { native: [], lgpl: false }),
}

if (check) {
  const stale = Object.entries(outputs).filter(([file, content]) => !existsSync(join(root, file)) || read(file) !== content)
  if (stale.length) {
    console.error(`Licențele nu mai sunt la zi în: ${stale.map(([f]) => f).join(', ')}.\nRegenerează: node scripts/third-party-licenses.mjs`)
    process.exit(1)
  }
  console.log(`Licențele sunt la zi (${npm.length} pachete npm, ${native.length} componente native, fonturile).`)
} else {
  for (const [file, content] of Object.entries(outputs)) writeFileSync(join(root, file), content)
  console.log(`Scrise: ${Object.keys(outputs).join(', ')} (${npm.length} pachete npm).`)
  console.log(relative(root, join(root, 'THIRD_PARTY_LICENSES.md')))
}
