import { runBackup } from './backup.js'

const url = process.env.DATABASE_URL
if (!url) {
  console.error('Lipsește DATABASE_URL')
  process.exit(1)
}
try {
  await runBackup(url)
} catch (err) {
  console.error(err instanceof Error ? err.message : err)
  process.exitCode = 1
}
