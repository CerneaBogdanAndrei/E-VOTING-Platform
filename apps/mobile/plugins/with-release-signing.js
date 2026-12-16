// Semnarea build-ului release cu cheia proprie a proiectului. Șablonul Expo semnează release-ul cu
// debug.keystore, aceeași cheie pentru toate proiectele React Native: oricine ar putea construi un APK cu
// aceeași semnătură, pe care Android l-ar instala ca „actualizare” peste aplicație, cu acces la datele ei
// (profilul cu CNP-ul și cheile de vot). Aici, release-ul se semnează doar cu cheia din mediu:
//   ANDROID_KEYSTORE_PATH      calea fișierului de cheie (în CI, decodat din secretul ANDROID_KEYSTORE_BASE64)
//   ANDROID_KEYSTORE_PASSWORD  parola fișierului
//   ANDROID_KEY_ALIAS          numele cheii din fișier
//   ANDROID_KEY_PASSWORD       parola cheii (la PKCS12, aceeași cu a fișierului)
// Dacă lipsește oricare, un build release (assembleRelease, bundleRelease) se oprește cu o eroare explicită;
// nu mai cade niciodată pe debug.keystore. Build-ul debug rămâne neschimbat.
// Cheia se generează o singură dată, cu `node scripts/generate-release-keystore.mjs` (din rădăcina proiectului).
// Proiectul android/ se generează la fiecare prebuild, deci schimbările se fac din acest plugin.

const { withAppBuildGradle } = require('expo/config-plugins')

const MARKER = '// evoting: semnarea release'
const ENV = ['ANDROID_KEYSTORE_PATH', 'ANDROID_KEYSTORE_PASSWORD', 'ANDROID_KEY_ALIAS', 'ANDROID_KEY_PASSWORD']

const SIGNING_CONFIG = `
        ${MARKER}: cheia proprie, doar din mediu (plugins/with-release-signing.js)
        release {
            def evotingKeystore = System.getenv('ANDROID_KEYSTORE_PATH')
            if (evotingKeystore) {
                storeFile file(evotingKeystore)
                storePassword System.getenv('ANDROID_KEYSTORE_PASSWORD')
                keyAlias System.getenv('ANDROID_KEY_ALIAS')
                keyPassword System.getenv('ANDROID_KEY_PASSWORD')
            }
        }`

const GUARD = `
${MARKER}: fără cheia proprie, un build release se oprește aici (nu se semnează cu debug.keystore)
gradle.taskGraph.whenReady { graph ->
    def releaseTasks = graph.allTasks.findAll { t -> t.project.path == project.path && t.name ==~ /(assemble|bundle|package|sign|validateSigning).*Release.*/ }
    if (!releaseTasks.isEmpty()) {
        def missing = ${JSON.stringify(ENV).replace(/"/g, "'")}.findAll { !System.getenv(it) }
        if (!missing.isEmpty()) {
            throw new GradleException("Build-ul release se semnează doar cu cheia proprie a proiectului. Lipsesc variabilele: " + missing.join(', ') + ". Cheia se generează cu: node scripts/generate-release-keystore.mjs")
        }
        def keystore = file(System.getenv('ANDROID_KEYSTORE_PATH'))
        if (!keystore.isFile()) {
            throw new GradleException("ANDROID_KEYSTORE_PATH nu indică un fișier: " + keystore.absolutePath)
        }
    }
}
`

/** Modifică textul din app/build.gradle; pică dacă șablonul s-a schimbat (să nu rămână semnat cu cheia de test). */
function applySigning(contents) {
  if (contents.includes(MARKER)) return contents
  // 1. release-ul folosește configurația „release”, nu „debug”: exact o înlocuire, în buildTypes.release
  const releaseType = /(buildTypes\s*\{[\s\S]*?release\s*\{[^}]*?)signingConfig\s+signingConfigs\.debug/
  if (!releaseType.test(contents)) {
    throw new Error('with-release-signing: nu găsesc „signingConfig signingConfigs.debug” în buildTypes.release (s-a schimbat șablonul Expo?)')
  }
  let next = contents.replace(releaseType, '$1signingConfig signingConfigs.release')
  // 2. configurația „release” lângă cea de debug
  if (!/signingConfigs\s*\{/.test(next)) throw new Error('with-release-signing: nu găsesc blocul signingConfigs în app/build.gradle')
  next = next.replace(/signingConfigs\s*\{/, (m) => `${m}${SIGNING_CONFIG}`)
  // 3. oprirea explicită când lipsește cheia
  return `${next}\n${GUARD}`
}

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') throw new Error('with-release-signing: app/build.gradle trebuie să fie Groovy')
    cfg.modResults.contents = applySigning(cfg.modResults.contents)
    return cfg
  })
}

module.exports.applySigning = applySigning
