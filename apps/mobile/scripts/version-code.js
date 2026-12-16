// versionCode pentru Android, calculat din versiunea semantică a aplicației (app.json → expo.version).
// Android instalează o actualizare doar dacă versionCode e mai mare sau egal; formula dă numere strict
// crescătoare odată cu versiunea: MAJOR·1.000.000 + MINOR·1.000 + PATCH (1.0.0 → 1000000, 1.2.3 → 1002003).
// Folosit de app.config.js și verificat de scripts/version.mjs (din rădăcina proiectului).

const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/

function versionCode(version) {
  const m = SEMVER.exec(String(version ?? ''))
  if (!m) throw new Error(`Versiunea aplicației trebuie să fie de forma MAJOR.MINOR.PATCH (acum: „${version}”)`)
  const [major, minor, patch] = m.slice(1).map(Number)
  if (minor > 999 || patch > 999) throw new Error(`MINOR și PATCH trebuie să fie cel mult 999 (acum: ${version})`)
  const code = major * 1_000_000 + minor * 1_000 + patch
  // limita impusă de Google Play
  if (code < 1 || code > 2_100_000_000) throw new Error(`versionCode ${code} e în afara intervalului permis de Android`)
  return code
}

module.exports = { versionCode }
