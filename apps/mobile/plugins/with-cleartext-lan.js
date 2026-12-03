// Android blochează în build-urile release orice conexiune HTTP necriptată. Aplicația are nevoie de ea doar
// pentru un server pornit pe un calculator din aceeași rețea Wi-Fi (http://192.168.…:3000, la o demonstrație);
// restricția „doar rețeaua locală” o face aplicația (src/api/config.ts, checkServerUrl): pe internet acceptă
// numai HTTPS. Proiectul android/ se generează la fiecare prebuild, deci setarea se pune din acest plugin.
const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins')

module.exports = function withCleartextLan(config) {
  return withAndroidManifest(config, (cfg) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults)
    app.$['android:usesCleartextTraffic'] = 'true'
    return cfg
  })
}
