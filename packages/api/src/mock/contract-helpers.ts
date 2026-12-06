// Re-exporturi și constante mici folosite de serverul integrat.
export * from '../contract/index.js'

/** Identitatea cu care lucrează comisia în simulator (nu există token). */
export const ROOT_ADMIN = { id: 'root', name: 'Administrator', role: 'comisie' as const }

/** Token-ul administratorului pe serverul integrat (modul demonstrativ); pe serverul real, ADMIN_TOKEN din .env. */
export const DEMO_ADMIN_TOKEN = 'demonstratie'
