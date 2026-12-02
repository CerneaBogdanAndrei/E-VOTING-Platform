// Toată schema bazei într-un singur script SQL (sql/schema.sql), pentru cine vrea să creeze tabelele
// lipindu-l într-un editor SQL (de exemplu SQL Editor-ul din Supabase), fără să pornească serverul.
// Scriptul face exact ce face migrate(): tabela schema_migrations, apoi fiecare migrare în ordine,
// notată ca aplicată, deci un server pornit după aceea nu mai aplică nimic. Se generează cu
// `npm run sql -w @evoting/backend`, iar un test verifică să fie la zi cu migrations/.

import { fileURLToPath } from 'node:url'
import { SCHEMA_MIGRATIONS_TABLE, type Migration } from './migrate.js'

export const SCHEMA_SQL_FILE = fileURLToPath(new URL('../../../sql/schema.sql', import.meta.url))

const HEADER = `-- Schema bazei de date a sistemului de vot verificabil, într-un singur script.
-- GENERAT din apps/backend/migrations/ cu „npm run sql -w @evoting/backend”: nu-l modifica de mână.
--
-- Supabase: SQL Editor → New query → lipești tot fișierul → Run. Se rulează pe o bază goală:
-- creează tabelele, constrângerile, trigger-ele append-only și Row Level Security, apoi notează
-- migrările în schema_migrations, ca serverul pornit după aceea să nu le mai aplice o dată.
-- Totul e într-o tranzacție: dacă tabelele există deja, scriptul se oprește fără să schimbe nimic.
--
-- Nu e obligatoriu: serverul aplică singur aceleași migrări la pornire (sau „npm run migrate”).
-- Datele (scrutine, voturi) nu sunt aici, doar structura: le creează serverul, prin API.`

export function buildSchemaSql(migrations: readonly Migration[]): string {
  const parts = [HEADER, '', 'BEGIN;', '', `${SCHEMA_MIGRATIONS_TABLE};`]
  for (const m of migrations) {
    if (!/^[\w.-]+$/.test(m.name)) throw new Error(`Numele migrării nu e sigur într-un șir SQL: ${m.name}`)
    parts.push('', `-- ───────────── ${m.name} ─────────────`, '', m.sql.trim(), '', `INSERT INTO schema_migrations (name) VALUES ('${m.name}');`)
  }
  parts.push('', 'COMMIT;', '')
  return parts.join('\n')
}
