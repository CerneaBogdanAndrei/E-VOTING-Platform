// Opțiunile de conexiune PostgreSQL, comune serverului și migrărilor.
// SSL e pornit automat pentru orice server care nu e local (Supabase, Neon etc.);
// DATABASE_SSL=off îl oprește, DATABASE_SSL=on îl forțează. Certificatul se verifică
// doar dacă DATABASE_CA conține CA-ul (PEM), pentru că pooler-ul Supabase folosește
// un CA propriu care nu e în lista implicită a lui Node.
// DATABASE_PASSWORD, dacă e dată, înlocuiește parola din URL: o parolă cu caractere speciale
// (@ # / ? %) nu mai trebuie codificată în URL. DATABASE_POOL_MAX limitează conexiunile deschise
// (Supabase gratuit: câteva zeci prin pooler, deci 10 e o valoare sigură).

import type pg from 'pg'

/** Numele serverului în lista conexiunilor bazei (pg_stat_activity, panoul Supabase). */
export const APPLICATION_NAME = 'evoting-backend'

const DEFAULT_POOL_MAX = 20

/** Locul parolei în adresa copiată din Supabase: „[YOUR-PASSWORD]” sau, mai nou, „[YOUR-DATABASE-PASSWORD]”. */
const SUPABASE_PLACEHOLDER = /\[YOUR-[A-Z-]*PASSWORD\]/

/** Adresa bazei, cu mesaje pe înțeles pentru greșelile frecvente la copierea ei din Supabase. */
function parseDatabaseUrl(databaseUrl: string, password: string | undefined): URL {
  const placeholder = SUPABASE_PLACEHOLDER.exec(databaseUrl)?.[0]
  if (!password && placeholder) {
    throw new Error(`DATABASE_URL conține încă „${placeholder}” din Supabase: pune parola bazei în locul lui sau în DATABASE_PASSWORD`)
  }
  let url: URL
  try {
    url = new URL(databaseUrl)
  } catch {
    // mesajul original ar conține adresa, deci și parola: nu se repetă
    throw new Error(
      'DATABASE_URL nu e o adresă validă (postgresql://utilizator:parola@server:port/baza). Dacă parola are caractere speciale, pune-o separat în DATABASE_PASSWORD.',
    )
  }
  // pg decodifică parola din URL, deci aici se codifică exact o dată
  if (password !== undefined) url.password = encodeURIComponent(password)
  return url
}

export function pgOptions(databaseUrl: string, env: NodeJS.ProcessEnv = process.env): pg.ClientConfig {
  const url = parseDatabaseUrl(databaseUrl, env.DATABASE_PASSWORD || undefined)
  // sslmode din URL ar suprascrie opțiunile de mai jos, așa că îl scoatem.
  const sslmode = url.searchParams.get('sslmode')
  url.searchParams.delete('sslmode')
  const local = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(url.hostname)
  const flag = env.DATABASE_SSL?.toLowerCase()
  // ordinea: DATABASE_SSL explicit, apoi sslmode din URL (disable îl oprește, orice altceva îl pornește), apoi „nu e local”
  const useSsl = flag === 'off' || flag === 'false' ? false : flag === 'on' || flag === 'true' ? true : sslmode === 'disable' ? false : sslmode ? true : !local
  const ca = env.DATABASE_CA?.replace(/\\n/g, '\n')
  return {
    connectionString: url.toString(),
    ssl: useSsl ? (ca ? { ca, rejectUnauthorized: true } : { rejectUnauthorized: false }) : false,
    application_name: APPLICATION_NAME,
  }
}

/** Câte conexiuni ține deschise serverul: DATABASE_POOL_MAX (1–100), implicit 20. */
export function poolSize(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.DATABASE_POOL_MAX
  if (raw === undefined || raw === '') return DEFAULT_POOL_MAX
  const n = Number(raw)
  if (!Number.isInteger(n) || n < 1 || n > 100) throw new Error('DATABASE_POOL_MAX trebuie să fie un număr întreg între 1 și 100')
  return n
}

/** Mesaj de avertizare când conexiunea e criptată, dar identitatea serverului nu e verificată. */
export function sslWarning(databaseUrl: string, env: NodeJS.ProcessEnv = process.env): string | null {
  const opts = pgOptions(databaseUrl, env)
  if (opts.ssl && typeof opts.ssl === 'object' && opts.ssl.rejectUnauthorized === false) {
    return 'Conexiunea la baza de date e criptată, dar certificatul serverului nu e verificat (posibil man-in-the-middle). Pune CA-ul furnizorului în DATABASE_CA.'
  }
  return null
}
