#!/usr/bin/env node
// Generează cheia de semnare a aplicației Android (release), o singură dată, pe calculatorul autorului.
//
//   node scripts/generate-release-keystore.mjs [--out DIRECTOR] [--alias NUME] [--dname "CN=…, C=RO"]
//
// Ce face:
//   1. creează un fișier PKCS12 cu o cheie RSA de 4096 de biți, valabilă ~27 de ani, în afara proiectului
//      (implicit în ~/.evoting-release/, niciodată în repo: .gitignore oprește oricum *.jks și *.p12);
//   2. alege o parolă aleatoare (32 de caractere) și o scrie lângă fișier, cu permisiuni 600;
//   3. scrie conținutul fișierului în base64, gata de pus în GitHub Secrets;
//   4. afișează numele exacte ale celor patru secrete și comenzile `gh secret set`.
// Fișierul nu se suprascrie: o cheie pierdută sau schimbată înseamnă că aplicația deja instalată nu mai
// primește actualizări (Android cere aceeași semnătură). Păstrează o copie a directorului într-un loc sigur.
//
// Are nevoie de `keytool` (din orice JDK; caută în JAVA_HOME, în PATH și în Android Studio) sau, dacă nu
// există, de Docker (folosește imaginea eclipse-temurin, doar pentru keytool).

import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir, platform } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const { values } = parseArgs({
  options: {
    out: { type: 'string', default: join(homedir(), '.evoting-release') },
    alias: { type: 'string', default: 'vot-verificabil' },
    dname: { type: 'string', default: 'CN=Vot verificabil, OU=Aplicatia alegatorului, C=RO' },
    help: { type: 'boolean', short: 'h' },
  },
})

if (values.help) {
  console.log('node scripts/generate-release-keystore.mjs [--out DIRECTOR] [--alias NUME] [--dname "CN=…, C=RO"]')
  process.exit(0)
}

const dir = resolve(values.out)
const repo = resolve(fileURLToPath(new URL('..', import.meta.url)))
const inside = (a, b) => (a.toLowerCase() + '/').replace(/\\/g, '/').startsWith(b.toLowerCase().replace(/\\/g, '/').replace(/\/?$/, '/'))
if (inside(dir, repo)) {
  console.error(`Directorul ${dir} e în interiorul proiectului. Alege unul din afara lui (cheia nu are ce căuta în repo).`)
  process.exit(1)
}

const keystoreName = 'vot-verificabil-release.p12'
const keystore = join(dir, keystoreName)
const passwordFile = join(dir, 'parola.txt')
const base64File = join(dir, 'keystore-base64.txt')
if (existsSync(keystore)) {
  console.error(`Există deja ${keystore}. Nu o suprascriu: schimbarea cheii ar opri actualizările aplicației instalate.`)
  process.exit(1)
}
mkdirSync(dir, { recursive: true })

// parolă fără caractere care ar încurca shell-ul sau Gradle: litere și cifre
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
const password = Array.from(randomBytes(32), (b) => alphabet[b % alphabet.length]).join('')

const keytoolArgs = (file) => [
  '-genkeypair',
  '-noprompt',
  '-storetype',
  'PKCS12',
  '-keystore',
  file,
  '-alias',
  values.alias,
  '-keyalg',
  'RSA',
  '-keysize',
  '4096',
  '-sigalg',
  'SHA256withRSA',
  '-validity',
  '10000',
  '-dname',
  values.dname,
  // parolele din variabile de mediu, nu din linia de comandă (nu apar în lista proceselor)
  '-storepass:env',
  'EVOTING_KEYSTORE_PASSWORD',
  '-keypass:env',
  'EVOTING_KEYSTORE_PASSWORD',
]

function findKeytool() {
  const exe = platform() === 'win32' ? 'keytool.exe' : 'keytool'
  const candidates = [
    process.env.JAVA_HOME && join(process.env.JAVA_HOME, 'bin', exe),
    'C:\\Program Files\\Android\\Android Studio\\jbr\\bin\\keytool.exe',
    '/Applications/Android Studio.app/Contents/jbr/Contents/Home/bin/keytool',
    '/opt/android-studio/jbr/bin/keytool',
  ].filter(Boolean)
  for (const c of candidates) if (existsSync(c)) return c
  const probe = spawnSync(exe, ['-help'], { stdio: 'ignore' })
  return probe.error ? null : exe
}

const env = { ...process.env, EVOTING_KEYSTORE_PASSWORD: password }
const keytool = findKeytool()
let result
if (keytool) {
  console.log(`keytool: ${keytool}`)
  result = spawnSync(keytool, keytoolArgs(keystore), { env, stdio: 'inherit' })
} else {
  const docker = spawnSync('docker', ['version', '--format', '{{.Server.Version}}'], { stdio: 'ignore' })
  if (docker.error || docker.status !== 0) {
    console.error('Nu găsesc keytool (instalează un JDK, de exemplu Temurin 17) și nici Docker pornit. Fără unul dintre ele nu pot genera cheia.')
    process.exit(1)
  }
  console.log('keytool nu e instalat: folosesc Docker (imaginea eclipse-temurin:17-jre)')
  result = spawnSync(
    'docker',
    ['run', '--rm', '-e', 'EVOTING_KEYSTORE_PASSWORD', '-v', `${dir}:/out`, 'eclipse-temurin:17-jre', 'keytool', ...keytoolArgs(`/out/${keystoreName}`)],
    { env, stdio: 'inherit' },
  )
}
if (result.status !== 0 || !existsSync(keystore)) {
  console.error('keytool nu a creat fișierul de cheie.')
  process.exit(1)
}

writeFileSync(passwordFile, `${password}\n`, { mode: 0o600 })
writeFileSync(base64File, readFileSync(keystore).toString('base64') + '\n', { mode: 0o600 })
for (const f of [keystore, passwordFile, base64File]) {
  try {
    chmodSync(f, 0o600)
  } catch {
    // Windows: permisiunile se moștenesc din directorul utilizatorului
  }
}

console.log(`
Cheia de semnare e gata, în ${dir}:
  ${keystoreName.padEnd(30)}fișierul de cheie (PKCS12)
  ${'parola.txt'.padEnd(30)}parola lui (aceeași pentru fișier și pentru cheie)
  ${'keystore-base64.txt'.padEnd(30)}fișierul, în base64, pentru GitHub

Pune aceste patru secrete în GitHub (Settings → Secrets and variables → Actions → New repository secret):
  ANDROID_KEYSTORE_BASE64    conținutul lui keystore-base64.txt
  ANDROID_KEYSTORE_PASSWORD  conținutul lui parola.txt
  ANDROID_KEY_ALIAS          ${values.alias}
  ANDROID_KEY_PASSWORD       conținutul lui parola.txt

Sau din terminal, cu GitHub CLI, din rădăcina proiectului:
  gh secret set ANDROID_KEYSTORE_BASE64 < "${base64File}"
  gh secret set ANDROID_KEYSTORE_PASSWORD < "${passwordFile}"
  gh secret set ANDROID_KEY_ALIAS --body "${values.alias}"
  gh secret set ANDROID_KEY_PASSWORD < "${passwordFile}"

Pentru un build local: ANDROID_KEYSTORE_PATH="${keystore}" și celelalte trei variabile cu aceleași valori.
Fă o copie a directorului ${dir} (de exemplu pe un stick, criptat): fără el, aplicația instalată nu mai poate fi actualizată.`)
