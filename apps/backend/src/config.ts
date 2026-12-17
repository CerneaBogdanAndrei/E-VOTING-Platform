import { randomBytes } from 'node:crypto'
import { availableParallelism } from 'node:os'
import { DEFAULT_TSA_URL } from '@evoting/api/timestamp'
import { credentialPublicKey, isCredentialPubkey } from '@evoting/crypto'

/**
 * Ce rulează procesul: `all` (implicit, totul într-un singur server), `registrar` (doar autoritatea de
 * înregistrare: rutele de înregistrare, cu cheia ei secretă) sau `ballot-box` (urna: tot în afară de
 * înregistrare, fără cheia secretă a autorității). Cu Docker Compose rulează separat, în containere diferite.
 */
export type ServerRole = 'all' | 'registrar' | 'ballot-box'

export interface AppConfig {
  databaseUrl: string
  /** Cheia HMAC pentru CNP, hex. Stă doar în mediul serverului, niciodată în baza de date. */
  cnpHmacKey: string
  /** Token-ul „rădăcină” al comisiei; cu el se creează membrii cu token propriu. */
  adminToken: string
  sessionSecret: string
  /** Certificatele CSCA de încredere pentru Passive Authentication. */
  cscaDir: string | null
  /**
   * Directoarele cu listele de revocare (CRL) ale emitenților, pe lângă apps/backend/crl/ (CRL_DIR, despărțite prin
   * virgulă; `npm run crl` le descarcă în primul).
   */
  crlDirs: string[]
  /** CRL_REQUIRED=true: un cip al cărui emitent nu are un CRL valabil e refuzat (implicit doar semnalat). */
  crlRequired: boolean
  /**
   * Se acceptă CSCA-ul de test (cipurile simulate)? Mereu în dezvoltare; în producție doar cu ALLOW_TEST_PKI=true,
   * pus explicit (docker-compose.dev.yml), altfel serverul refuză să pornească dacă îl găsește în CSCA_DIR.
   */
  allowTestPki: boolean
  port: number
  corsOrigins: string[] | true
  rateLimit: boolean
  /** Limita pentru rutele sensibile (autentificare, înregistrare, comisie), cereri pe minut per IP. */
  sensitiveLimit: number
  /** La cât timp verifică serverul scrutinele deschise a căror dată de închidere a trecut (0 = niciodată). */
  autoCloseIntervalMs: number
  /** Numărul de proxy-uri de încredere din față (Caddy, nginx), ca adresa IP reală să fie cea din X-Forwarded-For. */
  trustProxy: number
  production: boolean
  role: ServerRole
  /** Cheia secretă Ed25519 a autorității de înregistrare (hex); doar în rolurile `all` și `registrar`. */
  registrarSecretKey: string | null
  /** Cheia ei publică, pusă pe fiecare scrutin nou; null = scrutinele noi nu au autoritate de înregistrare. */
  registrarPublicKey: string | null
  /**
   * Pe câte fire (worker_threads) se validează buletinele primite: semnătura și dovezile ZK, zeci de ms
   * fiecare. 0 = în firul principal (implicit); cu mai multe nuclee, voturile simultane nu mai stau la coadă.
   */
  ballotWorkers: number
  /**
   * Autoritatea de marcare a timpului (RFC 3161) întrebată la închiderea votului: TSA_URL, implicit FreeTSA;
   * `TSA_URL=off` o oprește (registrul rămâne fără marcă, iar verificatorul arată pasul ca sărit).
   */
  tsaUrl: string | null
  /** Perioada de contestații: după câte ore de la rezultat (sau anulare) se pot șterge datele de identitate (GDPR). */
  purgeAfterHours: number
  /** După câte minute fără activitate expiră sesiunea unui membru al comisiei (ADMIN_SESSION_MINUTES, implicit 30). */
  adminSessionMinutes: number
  /** Cea mai veche versiune a aplicației mobile acceptată (MIN_APP_VERSION, implicit 1.0.0): sub ea, aplicația cere actualizarea. */
  minAppVersion: string
  /**
   * Confirmarea dublă: închiderea, anularea și ștergerea datelor cer doi membri diferiți (DUAL_CONTROL, implicit pornită;
   * `off` doar în dezvoltare, pentru testele cu o singură persoană).
   */
  dualControl: boolean
}

/** MIN_APP_VERSION: o versiune MAJOR.MINOR.PATCH, implicit 1.0.0. */
export function minAppVersionFrom(env: NodeJS.ProcessEnv): string {
  const value = env.MIN_APP_VERSION?.trim() || '1.0.0'
  if (!/^\d+\.\d+\.\d+$/.test(value)) throw new Error('MIN_APP_VERSION e o versiune de forma MAJOR.MINOR.PATCH (de exemplu 1.0.0)')
  return value
}

/** ADMIN_SESSION_MINUTES: între 5 și 720 de minute, implicit 30. */
export function sessionMinutesFrom(env: NodeJS.ProcessEnv): number {
  const value = env.ADMIN_SESSION_MINUTES ? Number(env.ADMIN_SESSION_MINUTES) : 30
  if (!Number.isInteger(value) || value < 5 || value > 720) throw new Error('ADMIN_SESSION_MINUTES e un număr întreg de minute, între 5 și 720')
  return value
}

/** PURGE_AFTER_HOURS: un număr de ore, implicit 72 (trei zile după rezultat). */
export function purgeAfterHoursFrom(env: NodeJS.ProcessEnv): number {
  const value = env.PURGE_AFTER_HOURS === undefined || env.PURGE_AFTER_HOURS === '' ? 72 : Number(env.PURGE_AFTER_HOURS)
  if (!Number.isFinite(value) || value < 0) throw new Error('PURGE_AFTER_HOURS e un număr de ore, cel puțin 0')
  return value
}

/** BALLOT_WORKERS: un număr de fire, „auto” (toate nucleele, mai puțin unul) sau 0. */
export function parseBallotWorkers(value: string | undefined): number {
  if (!value || value === '0') return 0
  if (value === 'auto') return Math.max(1, availableParallelism() - 1)
  const n = Number(value)
  if (!Number.isInteger(n) || n < 0 || n > 64) throw new Error('BALLOT_WORKERS e un număr de fire între 0 și 64, sau „auto”')
  return n
}

/**
 * Cheile autorității de înregistrare din mediu. REGISTRAR_SECRET_KEY (32 de octeți hex, `openssl rand -hex 32`)
 * dă și cheia publică; urna (`ballot-box`) primește doar REGISTRAR_PUBLIC_KEY.
 */
export function registrarKeys(env: NodeJS.ProcessEnv, role: ServerRole): { registrarSecretKey: string | null; registrarPublicKey: string | null } {
  const secret = env.REGISTRAR_SECRET_KEY?.trim().toLowerCase() || null
  const published = env.REGISTRAR_PUBLIC_KEY?.trim().toLowerCase() || null
  if (secret && !/^[0-9a-f]{64}$/.test(secret)) throw new Error('REGISTRAR_SECRET_KEY trebuie să aibă exact 32 de octeți, în hex (openssl rand -hex 32)')
  if (published && !isCredentialPubkey(published)) throw new Error('REGISTRAR_PUBLIC_KEY nu e o cheie publică Ed25519 validă (64 de caractere hex)')
  if (role === 'ballot-box' && secret)
    throw new Error('Urna (EVOTING_ROLE=ballot-box) nu trebuie să aibă REGISTRAR_SECRET_KEY: cheia stă doar la autoritatea de înregistrare')
  if (role === 'registrar' && !secret) throw new Error('Autoritatea de înregistrare (EVOTING_ROLE=registrar) are nevoie de REGISTRAR_SECRET_KEY')
  if (role === 'ballot-box' && !published)
    throw new Error('Urna (EVOTING_ROLE=ballot-box) are nevoie de REGISTRAR_PUBLIC_KEY, cheia publică a autorității de înregistrare')
  const derived = secret ? credentialPublicKey(secret) : null
  if (derived && published && derived !== published) throw new Error('REGISTRAR_PUBLIC_KEY nu corespunde lui REGISTRAR_SECRET_KEY')
  return { registrarSecretKey: secret, registrarPublicKey: derived ?? published }
}

export const CONFIG = Symbol('CONFIG')

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const role = (env.EVOTING_ROLE || 'all') as ServerRole
  if (!['all', 'registrar', 'ballot-box'].includes(role)) throw new Error('EVOTING_ROLE e „all”, „registrar” sau „ballot-box”')
  // autoritatea de înregistrare nu servește rutele comisiei, deci nu are nevoie de token-ul ei
  const missing = ['DATABASE_URL', 'CNP_HMAC_KEY', ...(role === 'registrar' ? [] : ['ADMIN_TOKEN'])].filter((k) => !env[k])
  if (missing.length) throw new Error(`Lipsesc variabilele de mediu: ${missing.join(', ')} (vezi .env.example)`)
  const cnpHmacKey = env.CNP_HMAC_KEY!.toLowerCase()
  if (!/^[0-9a-f]{64,}$/.test(cnpHmacKey)) throw new Error('CNP_HMAC_KEY trebuie să aibă cel puțin 32 de octeți, în hex (openssl rand -hex 32)')
  const adminToken = env.ADMIN_TOKEN || randomBytes(24).toString('hex')
  if (adminToken.length < 16) throw new Error('ADMIN_TOKEN trebuie să aibă cel puțin 16 caractere')
  const production = env.NODE_ENV === 'production'
  const registrar = registrarKeys(env, role)
  if (production && !registrar.registrarPublicKey) {
    console.warn('REGISTRAR_SECRET_KEY lipsește: scrutinele noi nu au autoritate de înregistrare, deci nimic nu oprește serverul să adauge credentiale')
  }
  // în producție, două setări nu mai au valori implicite: fără ele, serverul ar porni nesigur fără să se vadă
  if (production) {
    const unsafe = [
      // sesiunile alegătorilor se semnează cu el; generat la pornire, s-ar pierde la repornire și ar diferi între instanțe
      ...(role !== 'registrar' && !env.SESSION_SECRET ? ['SESSION_SECRET (openssl rand -hex 32)'] : []),
      // fără listă, orice site ar putea chema API-ul din browserul unui membru al comisiei
      ...(!env.CORS_ORIGINS ? ['CORS_ORIGINS (adresele site-ului, despărțite prin virgulă)'] : []),
    ]
    if (unsafe.length) throw new Error(`În producție (NODE_ENV=production) sunt obligatorii: ${unsafe.join(', ')}`)
    // cipurile de test (cu cheia Document Signer-ului știută de oricine are volumul) nu au ce căuta în producție
    if (env.DUAL_CONTROL === 'off') {
      throw new Error('În producție, confirmarea dublă (DUAL_CONTROL) nu se poate opri: închiderea, anularea și ștergerea datelor cer doi membri')
    }
    if (env.GENERATE_TEST_PKI === 'true' && env.ALLOW_TEST_PKI !== 'true') {
      throw new Error(
        'În producție, GENERATE_TEST_PKI=true ar face serverul să accepte cipuri simulate. Pentru un demo, pune explicit și ALLOW_TEST_PKI=true (docker-compose.dev.yml).',
      )
    }
  }
  return {
    databaseUrl: env.DATABASE_URL!,
    cnpHmacKey,
    adminToken,
    sessionSecret: env.SESSION_SECRET || randomBytes(32).toString('hex'),
    cscaDir: env.CSCA_DIR || null,
    crlDirs: (env.CRL_DIR ?? '')
      .split(',')
      .map((d) => d.trim())
      .filter(Boolean),
    crlRequired: env.CRL_REQUIRED === 'true',
    allowTestPki: !production || env.ALLOW_TEST_PKI === 'true',
    port: Number(env.PORT || 3000),
    corsOrigins: env.CORS_ORIGINS ? env.CORS_ORIGINS.split(',').map((s) => s.trim()) : true,
    rateLimit: env.RATE_LIMIT !== 'off',
    sensitiveLimit: Number(env.SENSITIVE_RATE_LIMIT || 30),
    // închiderea automată e treaba urnei, nu a autorității de înregistrare
    autoCloseIntervalMs: role === 'registrar' ? 0 : env.AUTO_CLOSE_INTERVAL_MS === undefined ? 60_000 : Number(env.AUTO_CLOSE_INTERVAL_MS),
    trustProxy: env.TRUST_PROXY === 'true' ? 1 : Number(env.TRUST_PROXY || 0) || 0,
    production,
    role,
    ...registrar,
    ballotWorkers: parseBallotWorkers(env.BALLOT_WORKERS),
    // autoritatea de înregistrare nu închide scrutine, deci nu cere mărci de timp
    tsaUrl: role === 'registrar' || env.TSA_URL === 'off' ? null : env.TSA_URL || DEFAULT_TSA_URL,
    purgeAfterHours: purgeAfterHoursFrom(env),
    adminSessionMinutes: sessionMinutesFrom(env),
    minAppVersion: minAppVersionFrom(env),
    dualControl: env.DUAL_CONTROL !== 'off',
  }
}
