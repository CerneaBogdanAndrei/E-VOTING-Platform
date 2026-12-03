// Copia de siguranță a bazei: `npm run backup -w @evoting/backend` scrie în backups/ un fișier SQL cu
// schema public (tabelele aplicației și datele lor), făcut cu pg_dump dintr-un container Docker
// `postgres:<versiunea serverului>-alpine`, ca pe calculator să nu trebuiască instalat PostgreSQL.
//
// Parola nu apare în linia de comandă: ajunge la pg_dump prin variabila PGPASSWORD a procesului.
// Certificatul bazei se verifică la fel ca la server (CA-ul Supabase din certs/ sau DATABASE_CA).
// Fișierul conține HMAC(CNP)-urile eligibililor și tot board-ul, deci backups/ nu intră în Git.
//
// Refacerea, într-o bază goală: docker run --rm -i -e PGPASSWORD postgres:17-alpine psql -h … -U … -d … < backups/fisier.sql

import { spawn } from 'node:child_process'
import { createWriteStream, mkdirSync, rmSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { isSupabaseHost, pgOptions } from './pg-options.js'

/** apps/backend/backups/ (din dist/src/db/ se urcă trei niveluri). */
export const BACKUPS_DIR = fileURLToPath(new URL('../../../backups/', import.meta.url))

export interface DumpPlan {
  image: string
  /** Argumentele pentru `docker run` (fără parolă și fără certificat: acestea vin prin mediu). */
  args: string[]
  env: Record<string, string>
  file: string
}

/** Comanda docker pentru pg_dump: imaginea potrivită versiunii serverului, conexiunea și SSL-ul. */
export function dumpPlan(databaseUrl: string, major: number, now: Date, env: NodeJS.ProcessEnv = process.env): DumpPlan {
  const opts = pgOptions(databaseUrl, env)
  const url = new URL(opts.connectionString!)
  // din container, „localhost” e chiar containerul: serverul de pe calculator e host.docker.internal
  const host = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(url.hostname) ? 'host.docker.internal' : url.hostname
  const ssl = opts.ssl
  const sslMode = !ssl ? 'disable' : typeof ssl === 'object' && ssl.ca ? 'verify-full' : 'require'
  const ca = typeof ssl === 'object' && typeof ssl.ca === 'string' ? ssl.ca : ''
  const image = `postgres:${major}-alpine`
  const stamp = now.toISOString().replace(/[:.]/g, '-').slice(0, 19)
  const name = `${isSupabaseHost(url.hostname) ? 'supabase' : url.hostname.split('.')[0] || 'baza'}-${stamp}.sql`
  return {
    image,
    env: { PGPASSWORD: decodeURIComponent(url.password), PGSSLMODE: sslMode, DB_CA: ca },
    file: `${BACKUPS_DIR}${name}`,
    args: [
      'run',
      '--rm',
      '-e',
      'PGPASSWORD',
      '-e',
      'PGSSLMODE',
      '-e',
      'DB_CA',
      '-e',
      'PGSSLROOTCERT=/tmp/ca.crt',
      image,
      'sh',
      '-c',
      // certificatul (public) se scrie în container dintr-o variabilă, fără volume montate
      'printf "%s" "$DB_CA" > /tmp/ca.crt; exec pg_dump "$@"',
      'pg_dump',
      '--host',
      host,
      '--port',
      url.port || '5432',
      '--username',
      decodeURIComponent(url.username),
      '--dbname',
      decodeURIComponent(url.pathname.slice(1)) || 'postgres',
      '--schema=public',
      '--no-owner',
      '--no-privileges',
    ],
  }
}

async function serverMajor(databaseUrl: string): Promise<number> {
  const client = new pg.Client(pgOptions(databaseUrl))
  await client.connect()
  try {
    const { rows } = await client.query<{ v: string }>("SELECT current_setting('server_version_num') AS v")
    return Math.floor(Number(rows[0].v) / 10000)
  } finally {
    await client.end()
  }
}

/** Face copia și întoarce calea fișierului. */
export async function runBackup(url: string, log: (line: string) => void = console.log): Promise<string> {
  const plan = dumpPlan(url, await serverMajor(url), new Date())
  mkdirSync(BACKUPS_DIR, { recursive: true })
  log(`pg_dump din ${plan.image} (prima rulare descarcă imaginea)…`)
  const out = createWriteStream(plan.file, { flags: 'wx' })
  const child = spawn('docker', plan.args, { env: { ...process.env, ...plan.env }, stdio: ['ignore', 'pipe', 'inherit'] })
  child.stdout.pipe(out)
  const code = await new Promise<number | null>((resolve, reject) => {
    child.on('error', reject)
    child.on('close', resolve)
  })
  await new Promise<void>((resolve) => out.close(() => resolve()))
  if (code !== 0) {
    rmSync(plan.file, { force: true })
    throw new Error(`pg_dump s-a oprit cu codul ${code}; nu s-a păstrat nicio copie incompletă`)
  }
  log(`Copia e gata: ${plan.file} (${Math.round(statSync(plan.file).size / 1024)} KB). Nu o pune în Git: conține HMAC(CNP)-urile.`)
  return plan.file
}
