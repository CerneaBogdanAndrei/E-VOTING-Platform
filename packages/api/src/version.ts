// Versiunea proiectului (aceeași în toate componentele) și versiunea protocolului. `VERSION` o ține la zi
// `node scripts/version.mjs set X.Y.Z`, iar `check` (rulat în CI) verifică să fie aceeași ca în package.json.

export const VERSION = '1.0.0'

/**
 * Versiunea protocolului criptografic pe care o vorbesc clienții și serverul de acum (scrutinele noi o primesc).
 * 1: scrutinele de dinainte de 1.0; 2: angajamentele cheilor trustees, pseudonimul CNP per scrutin, jurnalul cu lanț,
 * marca de timp. Un client care vede un server cu un protocol mai nou decât acesta trebuie actualizat.
 */
export const PROTOCOL_VERSION = 2
