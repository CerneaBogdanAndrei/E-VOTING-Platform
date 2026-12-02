// npm run sql: scrie sql/schema.sql din migrations/ (vezi schema-sql.ts).

import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { readMigrations } from './migrate.js'
import { buildSchemaSql, SCHEMA_SQL_FILE } from './schema-sql.js'

const migrations = await readMigrations()
await mkdir(dirname(SCHEMA_SQL_FILE), { recursive: true })
await writeFile(SCHEMA_SQL_FILE, buildSchemaSql(migrations))
console.log(`${SCHEMA_SQL_FILE}: ${migrations.length} migrări (${migrations.map((m) => m.name).join(', ')})`)
