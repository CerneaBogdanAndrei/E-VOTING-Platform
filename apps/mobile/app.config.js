// Configurația Expo: tot ce e în app.json, plus valorile calculate.
// versionCode (Android) și buildNumber (iOS) vin din versiunea semantică din app.json, ca fiecare versiune nouă
// să se poată instala peste cea veche (scripts/version-code.js). Versiunea se schimbă pentru tot proiectul
// deodată, din rădăcină: node scripts/version.mjs set X.Y.Z
const { versionCode } = require('./scripts/version-code.js')

module.exports = ({ config }) => ({
  ...config,
  android: { ...config.android, versionCode: versionCode(config.version) },
  ios: { ...config.ios, buildNumber: config.version },
})
