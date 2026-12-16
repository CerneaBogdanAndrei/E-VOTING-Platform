import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common'
import { X509Certificate } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CONFIG, type AppConfig } from '../config.js'
import { verifyPassiveAuth, type PassiveAuthResult } from './passive-auth.js'
import { TEST_PKI_ORGANIZATION } from './test-pki.js'

/**
 * Certificatele CSCA ale României, incluse în proiect (apps/backend/csca/, vezi README-ul de acolo): luate
 * din lista publică a Germaniei (BSI), după verificarea semnăturii ei. Cu ele, cardurile reale (CEI) trec
 * Passive Authentication fără nicio configurare. Din dist/src/nfc/ se urcă trei niveluri.
 */
export const BUNDLED_CSCA_DIR = fileURLToPath(new URL('../../../csca/', import.meta.url))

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
export class PassiveAuthService implements OnModuleInit {
  private readonly logger = new Logger('PassiveAuth')
  private trustStore: X509Certificate[] = []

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
  }

  /** `extra`: alte grupuri de date de pe cip (DG14, DG15), verificate și ele față de SOD. */
  async verify(dg1: Uint8Array, sod: Uint8Array, extra: Record<number, Uint8Array> = {}): Promise<PassiveAuthResult> {
    return verifyPassiveAuth(dg1, sod, this.trustStore, new Date(), extra)
  }
}
