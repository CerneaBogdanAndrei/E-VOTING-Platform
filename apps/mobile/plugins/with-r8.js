// R8 în build-ul release: micșorează codul (minify) și scoate resursele nefolosite (shrinkResources), deci APK-ul e mai
// mic și mai greu de citit. Proiectul android/ se generează la fiecare prebuild, deci totul se face din acest plugin:
//   - gradle.properties: android.enableMinifyInReleaseBuilds=true și android.enableShrinkResourcesInReleaseBuilds=true
//     (proprietățile citite de app/build.gradle din șablonul Expo);
//   - app/proguard-rules.pro: regulile de mai jos, adăugate o singură dată (după marcaj).
// Build-ul debug rămâne neschimbat. Regulile păstrează (keep) codul pe care R8 nu-l vede folosit direct: cel găsit prin
// reflecție, prin nume de clase scrise ca text sau prin JNI.

const { withDangerousMod, withGradleProperties } = require('expo/config-plugins')
const fs = require('node:fs')
const path = require('node:path')

const MARKER = '# evoting: regulile R8 (plugins/with-r8.js)'

const RULES = `
${MARKER}

# Atributele de care au nevoie reflecția Kotlin (modulele Expo), genericele și adnotările (@DoNotStrip, @ReactMethod).
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod,Exceptions,SourceFile,LineNumberTable
-keep class kotlin.Metadata { *; }

# Modulele native ale aplicației (NFC, seiful cheilor, OCR): Expo le creează după numele clasei, din lista de autolinking,
# iar funcțiile lor sunt chemate din JavaScript prin reflecție.
-keep class ro.udjg.evoting.** { *; }

# Expo: modulele (expo.modules.*), argumentele și înregistrările (Record) convertite din JSON prin reflecție Kotlin.
-keep class expo.modules.** { *; }
-keep class * implements expo.modules.kotlin.records.Record { *; }
-keepclassmembers class * { @expo.modules.kotlin.records.Field *; }

# React Native: clasele chemate din C++ (JNI) și modulele găsite după nume. Bibliotecile RN aduc și ele reguli
# (consumer rules); acestea acoperă ce trece prin JNI și Hermes.
-keep class com.facebook.jni.** { *; }
-keep class com.facebook.hermes.** { *; }
-keep class com.facebook.react.bridge.** { *; }
-keep class com.facebook.react.turbomodule.** { *; }
-keep class com.facebook.react.fabric.** { *; }
-keep @com.facebook.proguard.annotations.DoNotStrip class *
-keepclassmembers class * { @com.facebook.proguard.annotations.DoNotStrip *; }

# JMRTD (ICAO 9303: PACE, DG1, SOD, DG14, DG15, Active și Chip Authentication): găsește protocoalele și structurile ASN.1
# după OID și nume. Codul pentru poze (DG2, JPEG 2000) folosește java.awt și javax.imageio, care pe Android lipsesc și nu
# se cheamă niciodată (poza nu se citește).
-keep class org.jmrtd.** { *; }
-dontwarn org.jmrtd.**
-dontwarn java.awt.**
-dontwarn javax.imageio.**

# SCUBA (legătura IsoDep cu cipul): partea de PC folosește javax.smartcardio, absent pe Android.
-keep class net.sf.scuba.** { *; }
-dontwarn javax.smartcardio.**
-dontwarn net.sf.scuba.**

# Bouncy Castle: furnizorul criptografic (PACE pe curbe eliptice, brainpool) își înregistrează algoritmii după numele
# claselor, ca text, deci R8 nu-i vede folosiți. Referințele la LDAP (javax.naming) nu se folosesc pe Android.
-keep class org.bouncycastle.** { *; }
-dontwarn org.bouncycastle.**
-dontwarn javax.naming.**

# ML Kit (recunoașterea textului din MRZ, pe telefon): modelul și componentele se încarcă prin reflecție (Firebase
# components, Play Services). Bibliotecile aduc reguli proprii; acestea le completează.
-keep class com.google.mlkit.** { *; }
-keep class com.google.android.gms.internal.mlkit_vision_text_common.** { *; }
-keep class com.google.android.gms.internal.mlkit_vision_common.** { *; }
-keep class com.google.firebase.components.** { *; }
-dontwarn com.google.mlkit.**

# JSON: clasele serializate cu org.json sau Gson prin reflecție (câmpurile păstrate cu numele lor).
-keepclassmembers class * { @com.google.gson.annotations.SerializedName <fields>; }
-dontwarn com.google.gson.**
`

module.exports = function withR8(config) {
  config = withGradleProperties(config, (cfg) => {
    for (const key of ['android.enableMinifyInReleaseBuilds', 'android.enableShrinkResourcesInReleaseBuilds']) {
      const existing = cfg.modResults.find((item) => item.type === 'property' && item.key === key)
      if (existing) existing.value = 'true'
      else cfg.modResults.push({ type: 'property', key, value: 'true' })
    }
    return cfg
  })
  return withDangerousMod(config, [
    'android',
    async (cfg) => {
      const file = path.join(cfg.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro')
      const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
      if (!current.includes(MARKER)) fs.writeFileSync(file, `${current.trimEnd()}\n${RULES}`)
      return cfg
    },
  ])
}

module.exports.RULES = RULES
module.exports.MARKER = MARKER
