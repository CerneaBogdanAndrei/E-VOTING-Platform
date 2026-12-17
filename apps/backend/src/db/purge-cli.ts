// Ștergerea datelor de identitate ale unui scrutin încheiat (GDPR), din linia de comandă, pentru administratorul bazei:
//   npm run purge -w @evoting/backend -- --election ID --confirm ID
// Aceleași reguli ca butonul din panoul comisiei: doar după rezultat (sau anulare) și după perioada de contestații
// (PURGE_AFTER_HOURS, implicit 72 de ore). --confirm trebuie să repete ID-ul scrutinului (ștergerea e definitivă).

import { parseArgs } from 'node:util'
import pg from 'pg'
import { purgeAfterHoursFrom } from '../config.js'
import { purgeIdentity, PurgeRefused } from '../elections/purge.js'
import { pgOptions } from './pg-options.js'

const { values } = parseArgs({ options: { election: { type: 'string' }, confirm: { type: 'string' } } })
const id = values.election
if (!id || values.confirm !== id) {
  console.error('Folosire: npm run purge -w @evoting/backend -- --election ID --confirm ID (același ID, ca ștergerea să fie intenționată)')
  process.exit(1)
}
if (!process.env.DATABASE_URL) {
  console.error('Lipsește DATABASE_URL (vezi .env.example)')
  process.exit(1)
}
const client = new pg.Client(pgOptions(process.env.DATABASE_URL))
client.on('error', () => undefined)
await client.connect()
try {
  await client.query('BEGIN')
  const outcome = await purgeIdentity(client, id, { actor: 'admin-cli', purgeAfterHours: purgeAfterHoursFrom(process.env) })
  await client.query('COMMIT')
  console.log(
    `Datele de identitate ale scrutinului ${id} au fost șterse: ${outcome.eligibleDeleted} eligibili, ${outcome.registrationsUnlinked} legături persoană–credential. Registrul și rezultatul rămân verificabile.`,
  )
} catch (err) {
  await client.query('ROLLBACK').catch(() => undefined)
  console.error(err instanceof PurgeRefused ? err.message : `Ștergerea a eșuat: ${(err as Error).message}`)
  process.exitCode = 1
} finally {
  await client.end().catch(() => undefined)
}
