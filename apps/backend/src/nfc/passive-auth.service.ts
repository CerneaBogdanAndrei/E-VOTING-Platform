import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common'
import { X509Certificate } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CONFIG, type AppConfig } from '../config.js'
import { loadCrls, trustedCrls, type RevocationList } from './crl.js'
import { verifyPassiveAuth, type PassiveAuthResult } from './passive-auth.js'
import { TEST_PKI_ORGANIZATION } from './test-pki.js'

/**
 * Certificatele CSCA ale României, incluse în proiect (apps/backend/csca/, vezi README-ul de acolo): luate
 * din lista publică a Germaniei (BSI), după verificarea semnăturii ei. Cu ele, cardurile reale (CEI) trec
 * Passive Authentication fără nicio configurare. Din dist/src/nfc/ se urcă trei niveluri.
 */
export const BUNDLED_CSCA_DIR = fileURLToPath(new URL('../../../csca/', import.meta.url))

/** Listele de revocare (CRL) descărcate cu `npm run crl` (apps/backend/crl/, vezi README-ul de acolo). */
export const BUNDLED_CRL_DIR = fileURLToPath(new URL('../../../crl/', import.meta.url))

/** La cât timp se recitesc CRL-urile de pe disc (după un `npm run crl`, fără repornirea serverului). */
const CRL_RELOAD_MS = 60 * 60_000

/** Încarcă certificatele CSCA (PEM sau DER) din directorul configurat. */
export async function loadTrustStore(dir: string): Promise<X509Certificate[]> {
  const certs: X509Certificate[] = []
  for (const file of await readdir(dir)) {
    if (!/\.(pem|crt|cer|der)$/i.test(file)) continue
    const data = await readFile(join(dir, file))
    const text = data.toString('latin1')
    const pems = text.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g)
    if (pems) for (const pem of pems) certs.push(new X509Certificate(pem))
    else certs.push(new X509Certificate(data))
  }
  return certs
}

/** Certificatul e CSCA-ul PKI-ului de test (generat de test-pki.ts pentru cipurile simulate)? */
export const isTestCsca = (cert: X509Certificate) => cert.subject.split('\n').includes(`O=${TEST_PKI_ORGANIZATION}`)

@Injectable()
export class PassiveAuthService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('PassiveAuth')
  private trustStore: X509Certificate[] = []
  private crls: RevocationList[] = []
  private crlTimer?: NodeJS.Timeout

  constructor(@Inject(CONFIG) private readonly config: AppConfig) {}

  async onModuleInit() {
    // CSCA-urile României, incluse în proiect, plus cele din CSCA_DIR (de exemplu PKI-ul de test)
    for (const dir of [BUNDLED_CSCA_DIR, this.config.cscaDir]) {
      if (!dir) continue
      try {
        const certs = await loadTrustStore(dir)
        this.trustStore.push(...certs)
        this.logger.log(`${certs.length} certificate CSCA încărcate din ${dir}`)
      } catch (err) {
        this.logger.warn(`Nu am putut citi ${dir}: ${(err as Error).message}`)
      }
    }
    const testCerts = this.trustStore.filter(isTestCsca)
    if (testCerts.length && !this.config.allowTestPki) {
      // un volum vechi poate păstra CSCA-ul de test și după ce GENERATE_TEST_PKI a fost oprit
      throw new Error(
        `CSCA_DIR conține CSCA-ul de test (${testCerts.length}): în producție serverul ar accepta cipuri simulate. Șterge-l din ${this.config.cscaDir} sau, pentru un demo, pune ALLOW_TEST_PKI=true.`,
      )
    }
    if (testCerts.length) this.logger.warn('CSCA-ul de test e acceptat: cipurile simulate trec Passive Authentication (doar pentru dezvoltare și demo)')
    if (this.trustStore.length === 0) this.logger.warn('Niciun certificat CSCA: înregistrarea prin NFC va fi refuzată')
    await this.loadRevocationLists()
    this.crlTimer = setInterval(() => void this.loadRevocationLists().catch((err) => this.logger.warn(`CRL: ${(err as Error).message}`)), CRL_RELOAD_MS)
    this.crlTimer.unref()
  }

  onModuleDestroy() {
    clearInterval(this.crlTimer)
  }

  /**
   * Citește CRL-urile din apps/backend/crl/ și din CRL_DIR și le păstrează în memorie doar pe cele semnate de un CSCA
   * de încredere. Spune în jurnalul serverului ce a găsit: CRL-urile vechi, cele respinse și emitenții fără CRL.
   */
  async loadRevocationLists(): Promise<RevocationList[]> {
    const lists: RevocationList[] = []
    for (const dir of [BUNDLED_CRL_DIR, ...this.config.crlDirs]) {
      try {
        const loaded = await loadCrls(dir)
        lists.push(...loaded.lists)
        for (const e of loaded.errors) this.logger.warn(`CRL ilizibil ${e.source}: ${e.reason}`)
      } catch (err) {
        // directorul inclus poate lipsi (de exemplu într-o imagine fără CRL-uri); CRL_DIR cerut explicit, nu
        if (dir !== BUNDLED_CRL_DIR || (err as NodeJS.ErrnoException).code !== 'ENOENT') this.logger.warn(`Nu am putut citi ${dir}: ${(err as Error).message}`)
      }
    }
    const { trusted, rejected } = trustedCrls(lists, this.trustStore)
    for (const r of rejected) this.logger.warn(`CRL ignorat ${r.source}: ${r.reason}`)
    const now = new Date()
    for (const crl of trusted) {
      const stale = crl.nextUpdate && crl.nextUpdate < now
      const line = `CRL ${crl.issuerText}: din ${crl.thisUpdate.toISOString().slice(0, 10)}, ${crl.revoked.size} certificate revocate`
      if (stale) this.logger.warn(`${line}, EXPIRAT din ${crl.nextUpdate!.toISOString().slice(0, 10)} (rulează npm run crl)`)
      else this.logger.log(`${line}, valabil până la ${crl.nextUpdate?.toISOString().slice(0, 10) ?? '(nespecificat)'}`)
    }
    if (trusted.length === 0 && this.trustStore.length) {
      const message = 'Niciun CRL: revocarea certificatelor Document Signer nu se verifică (npm run crl le descarcă)'
      if (this.config.crlRequired) this.logger.warn(`${message}; cu CRL_REQUIRED=true, înregistrarea prin NFC va fi refuzată`)
      else this.logger.warn(message)
    }
    this.crls = trusted
    return trusted
  }

  /** `extra`: alte grupuri de date de pe cip (DG14, DG15), verificate și ele față de SOD. */
  async verify(dg1: Uint8Array, sod: Uint8Array, extra: Record<number, Uint8Array> = {}): Promise<PassiveAuthResult> {
    return verifyPassiveAuth(dg1, sod, this.trustStore, { extra, crls: this.crls, requireCrl: this.config.crlRequired })
  }
}
