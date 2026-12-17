/**
 * Starea serverului (`GET /health`): baza de date răspunde, plus versiunile, ca aplicația să știe dacă trebuie
 * actualizată (versiunea ei sub `minAppVersion` sau un protocol mai nou decât cel pe care îl vorbește).
 */
export interface HealthInfo {
  ok: boolean
  database: boolean
  latencyMs: number
  /** Versiunea protocolului criptografic al scrutinelor noi (PROTOCOL_VERSION). */
  protocolVersion: number
  /** Cea mai veche versiune a aplicației mobile acceptată de server (MIN_APP_VERSION, implicit 1.0.0). */
  minAppVersion: string
  /** Versiunea serverului (din package.json). */
  serverVersion: string
}
