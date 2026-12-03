// Re-exporturi și constante mici folosite de backend-ul simulat.
export * from '../contract/index.js'

/** Identitatea cu care lucrează comisia în simulator (nu există token). */
export const ROOT_ADMIN = { id: 'root', name: 'Administrator', role: 'comisie' as const }
