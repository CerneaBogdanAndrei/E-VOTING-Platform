// Versiunea proiectului (aceeași în toate componentele) și versiunea protocolului. `VERSION` o ține la zi
// `node scripts/version.mjs set X.Y.Z`, iar `check` (rulat în CI) verifică să fie aceeași ca în package.json.

export const VERSION = '1.0.0'

/**
 * Versiunea protocolului criptografic pe care o vorbesc clienții și serverul de acum (scrutinele noi o primesc).
 * 1: scrutinele de dinainte de 1.0; 2: angajamentele cheilor trustees, pseudonimul CNP per scrutin, jurnalul cu lanț,
 * marca de timp. Un client care vede un server cu un protocol mai nou decât acesta trebuie actualizat.
 */
export const PROTOCOL_VERSION = 2

/** Unde e mereu ultima versiune stabilă a aplicației Android (Release-ul GitHub, publicat de workflow-ul „Lansare”). */
export const LATEST_APK_URL = 'https://github.com/CerneaBogdanAndrei/E-VOTING-Platform/releases/latest/download/vot-verificabil.apk'

/** Compară două versiuni MAJOR.MINOR.PATCH: negativ, zero sau pozitiv. O versiune nevalidă e tratată ca 0.0.0. */
export function compareVersions(a: string, b: string): number {
  const parts = (v: string) => (/^\d+\.\d+\.\d+$/.test(v) ? v.split('.').map(Number) : [0, 0, 0])
  const [x, y] = [parts(a), parts(b)]
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]
  return 0
}

export type AppCompatibility = { ok: true } | { ok: false; reason: 'old-app' | 'protocol'; text: string }

/**
 * Poate aplicația (versiunea `appVersion`, care vorbește protocolul `supportedProtocol`) să lucreze cu serverul? Nu, dacă
 * serverul cere o versiune mai nouă (`minAppVersion`) sau folosește un protocol pe care aplicația nu-l cunoaște.
 */
export function appCompatibility(
  appVersion: string,
  health: { minAppVersion?: string; protocolVersion?: number },
  supportedProtocol = PROTOCOL_VERSION,
): AppCompatibility {
  if (health.protocolVersion !== undefined && health.protocolVersion > supportedProtocol) {
    return {
      ok: false,
      reason: 'protocol',
      text: `Serverul folosește o versiune mai nouă a protocolului de vot (${health.protocolVersion}), pe care această aplicație nu o cunoaște (${supportedProtocol}).`,
    }
  }
  if (health.minAppVersion && compareVersions(appVersion, health.minAppVersion) < 0) {
    return {
      ok: false,
      reason: 'old-app',
      text: `Serverul cere cel puțin versiunea ${health.minAppVersion} a aplicației; pe telefon e ${appVersion}.`,
    }
  }
  return { ok: true }
}
