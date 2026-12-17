// Înregistrarea alegătorului: prin OCR (CNP-ul citit de pe MRZ, nivel „optic”) sau
// prin NFC (DG1 + SOD verificate cu Passive Authentication, nivel „criptografic”).
// În bază intră doar HMAC(CNP) și cheia publică a credentialului. O persoană deja
// înregistrată care n-a votat își poate înlocui credentialul (alt telefon), dar nu
// cu un nivel de încredere mai mic. Autoritatea de înregistrare semnează fiecare credential
// cu cheia ei (REGISTRAR_SECRET_KEY), iar urna și verificatorul public acceptă doar credentiale semnate.
//
// Active Authentication cu provocarea serverului (limita A8): telefonul cere o provocare de 8 octeți
// (`POST /elections/:id/register/nfc/challenge`), cipul o semnează la citire, iar serverul verifică semnătura cu
// cheia din DG15 (verificat în SOD). Provocarea e legată de scrutin, de unică folosință și expiră după 5 minute, deci
// o semnătură înregistrată de pe cipul original nu mai poate fi refolosită de o copie. La scrutinele „doar NFC”,
// documentele cu DG15 trebuie să treacă prin ea; politica `required` refuză și documentele fără DG15.

import { randomBytes } from 'node:crypto'
import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common'
import {
  base64ToBytes,
  isValidCnp,
  mrzFromDg1,
  parseMrz,
  type ActiveAuthenticationPolicy,
  type ChipCheck,
  type NfcChallenge,
  type Registration,
  type RegistrationMethod,
  type TrustLevel,
} from '@evoting/api'
import { cnpFingerprint, isCredentialPubkey, signRegistration } from '@evoting/crypto'
import { AuditService } from '../audit/audit.service.js'
import { randomToken } from '../common/security.js'
import { bad, badWithCode, obj, str } from '../common/validate.js'
import { CONFIG, type AppConfig } from '../config.js'
import { Database, isUniqueViolation } from '../db/database.service.js'
import { ElectionsRepository } from '../elections/elections.repository.js'
import { verifyActiveAuthentication } from '../nfc/chip-auth.js'
import { PassiveAuthService } from '../nfc/passive-auth.service.js'

const TRUST_RANK: Record<TrustLevel, number> = { optic: 1, criptografic: 2 }

/** Cât e valabilă provocarea pentru Active Authentication: cât să apropii buletinul de telefon, nu mai mult. */
const NFC_CHALLENGE_SECONDS = 300

@Injectable()
export class RegistrationService {
  constructor(
    private readonly db: Database,
    private readonly elections: ElectionsRepository,
    private readonly audit: AuditService,
    private readonly passiveAuth: PassiveAuthService,
    @Inject(CONFIG) private readonly config: AppConfig,
  ) {}

  async registerOcr(electionId: string, body: unknown): Promise<Registration> {
    const input = obj(body, 'înregistrarea')
    const cnp = str(input.cnp, 'CNP', { max: 13 })
    if (!isValidCnp(cnp)) throw bad('CNP invalid')
    return this.register(electionId, cnp, input.credentialPubkey, 'ocr')
  }

  /** O provocare nouă pentru Active Authentication, legată de scrutin (doar în configurare sau cu votul deschis). */
  async nfcChallenge(electionId: string): Promise<NfcChallenge> {
    const { rows } = await this.db.query<{ status: string }>('SELECT status FROM elections WHERE id = $1', [electionId])
    if (!rows[0]) throw new NotFoundException('Scrutinul nu există')
    if (rows[0].status !== 'draft' && rows[0].status !== 'open') throw new ConflictException('Înregistrarea s-a închis pentru acest scrutin')
    const id = `nfc-${randomToken(12)}`
    const nonce = randomBytes(8)
    const inserted = await this.db.query<{ expires_at: Date }>(
      'INSERT INTO nfc_challenges (id, election_id, nonce, expires_at) VALUES ($1, $2, $3, now() + make_interval(secs => $4)) RETURNING expires_at',
      [id, electionId, nonce, NFC_CHALLENGE_SECONDS],
    )
    // cele expirate de mult nu mai folosesc la nimic
    await this.db.query("DELETE FROM nfc_challenges WHERE expires_at < now() - interval '1 hour'")
    return { id, challenge: nonce.toString('base64'), expiresAt: inserted.rows[0].expires_at.toISOString() }
  }

  /**
   * NFC: serverul face Passive Authentication pe SOD (semnătura până la CSCA și
   * hash-ul DG1), apoi extrage CNP-ul din MRZ-ul din DG1. Verificarea e aici, nu
   * în aplicație, pentru că o aplicație modificată ar putea pretinde orice.
   * Dacă telefonul a trimis și dovezile anti-clonare (DG14, DG15, semnătura cipului),
   * hash-urile lor trebuie să fie în SOD, iar semnătura cipului trebuie să fie validă.
   */
  async registerNfc(electionId: string, body: unknown): Promise<Registration> {
    const input = obj(body, 'înregistrarea')
    let dg1: Uint8Array
    let sod: Uint8Array
    try {
      dg1 = base64ToBytes(str(input.dg1, 'DG1', { max: 2000 }))
      sod = base64ToBytes(str(input.sod, 'SOD', { max: 20000 }))
    } catch {
      throw bad('DG1 și SOD trebuie trimise în base64')
    }
    const chip = chipEvidence(input.chip)
    const extra: Record<number, Uint8Array> = {}
    if (chip.dg14) extra[14] = chip.dg14
    if (chip.dg15) extra[15] = chip.dg15
    const pa = await this.passiveAuth.verify(dg1, sod, extra)
    if (!pa.ok) throw badWithCode(`Passive Authentication a eșuat: ${pa.reason}`, pa.code)
    const { rows } = await this.db.query<{ require_nfc: boolean; active_auth: ActiveAuthenticationPolicy }>(
      'SELECT require_nfc, active_auth FROM elections WHERE id = $1',
      [electionId],
    )
    if (!rows[0]) throw new NotFoundException('Scrutinul nu există')
    const chipCheck = await this.chipCheck(electionId, rows[0], chip, pa.dataGroups)
    let mrz
    try {
      mrz = parseMrz(mrzFromDg1(dg1))
    } catch (err) {
      throw bad(`DG1 invalid: ${(err as Error).message}`)
    }
    if (!mrz?.valid) throw bad('MRZ-ul din DG1 nu trece cifrele de control')
    if (mrz.expired) throw bad('Documentul este expirat')
    if (!mrz.cnp) throw bad('CNP-ul nu a putut fi extras din DG1')
    return this.register(
      electionId,
      mrz.cnp,
      input.credentialPubkey,
      'nfc',
      { dsc: pa.signer, crl: pa.revocation, chip: chipCheck ?? 'neverificat' },
      chipCheck,
    )
  }

  /**
   * Cum se știe că cipul e cel original. Cu provocarea serverului (`aaChallengeId`), Active Authentication dovedește
   * cipul chiar la înscriere. La scrutinele „doar NFC” ea e obligatorie pentru documentele care o au (DG15 în SOD) și,
   * cu politica `required`, pentru toate. Altfel rămân dovezile de la citirea profilului (`checkChip`).
   */
  private async chipCheck(
    electionId: string,
    e: { require_nfc: boolean; active_auth: ActiveAuthenticationPolicy },
    chip: ChipInput,
    dataGroups: number[],
  ): Promise<ChipCheck | null> {
    if (chip.aaChallengeId) return this.serverChallenge(electionId, e, chip)
    if (e.require_nfc) {
      if (dataGroups.includes(15)) {
        throw badWithCode(
          'Documentul are Active Authentication (DG15): la acest scrutin, cipul trebuie să semneze provocarea serverului chiar la înscriere. Citește din nou cipul din aplicație.',
          'AA_CHALLENGE_REQUIRED',
        )
      }
      if (e.active_auth === 'required') {
        throw badWithCode('Scrutinul cere Active Authentication, dar documentul nu o are (DG15 lipsește din SOD)', 'AA_UNSUPPORTED')
      }
    }
    return checkChip(chip)
  }

  /** Provocarea serverului: consumată (o singură dată, pentru acest scrutin, înainte să expire), apoi semnătura cipului peste ea. */
  private async serverChallenge(
    electionId: string,
    e: { require_nfc: boolean; active_auth: ActiveAuthenticationPolicy },
    chip: ChipInput,
  ): Promise<ChipCheck | null> {
    if (!chip.dg15 || !chip.aaSignature) throw badWithCode('Lipsesc DG15 sau semnătura cipului peste provocarea serverului', 'AA_INVALID')
    const { rows } = await this.db.query<{ nonce: Buffer }>(
      'UPDATE nfc_challenges SET used_at = now() WHERE id = $1 AND election_id = $2 AND used_at IS NULL AND expires_at > now() RETURNING nonce',
      [chip.aaChallengeId, electionId],
    )
    if (!rows[0]) {
      const { rows: found } = await this.db.query<{ election_id: string; used_at: Date | null }>(
        'SELECT election_id, used_at FROM nfc_challenges WHERE id = $1',
        [chip.aaChallengeId],
      )
      const reason = !found[0] || found[0].election_id !== electionId ? 'nu există la acest scrutin' : found[0].used_at ? 'a fost deja folosită' : 'a expirat'
      throw badWithCode(`Provocarea pentru Active Authentication ${reason}. Citește din nou cipul.`, 'AA_CHALLENGE_INVALID')
    }
    const nonce = new Uint8Array(rows[0].nonce)
    if (chip.aaChallenge && !Buffer.from(chip.aaChallenge).equals(Buffer.from(nonce))) {
      throw badWithCode('Cipul a semnat altă provocare decât cea dată de server', 'AA_CHALLENGE_INVALID')
    }
    const aa = verifyActiveAuthentication({ dg15: chip.dg15, dg14: chip.dg14, challenge: nonce, signature: chip.aaSignature })
    if (aa.ok) return 'active-authentication-server'
    if (aa.definitive) {
      throw badWithCode(`Semnătura cipului peste provocarea serverului nu e validă: ${aa.reason}. Datele pot fi copiate pe alt cip.`, 'AA_INVALID')
    }
    // cheia sau semnătura nu au putut fi înțelese (de exemplu o curbă necunoscută): nu e o dovadă de clonare
    if (e.require_nfc && e.active_auth === 'required') throw badWithCode(`Semnătura cipului nu a putut fi verificată: ${aa.reason}`, 'AA_UNVERIFIABLE')
    return chip.dg14 && chip.chipAuthentication === 'ok' ? 'chip-authentication' : null
  }

  private async register(
    electionId: string,
    cnp: string,
    credentialPubkey: unknown,
    method: RegistrationMethod,
    extra: Record<string, unknown> = {},
    chipCheck: ChipCheck | null = null,
  ): Promise<Registration> {
    if (!isCredentialPubkey(credentialPubkey)) throw bad('Cheia de credential nu e o cheie publică Ed25519 validă')
    const trustLevel: TrustLevel = method === 'nfc' ? 'criptografic' : 'optic'
    return this.db.transaction(async (client) => {
      // Blocare partajată: înregistrările unor persoane diferite merg în paralel (cu o bază la distanță,
      // una după alta ar dura câte câteva sute de ms fiecare), dar nu se suprapun cu închiderea votului,
      // cu scoaterea din listă sau cu un vot, care blochează exclusiv. Aceeași persoană de pe două telefoane
      // deodată e oprită de constrângerile UNIQUE de mai jos.
      const e = await this.elections.lock(client, electionId, 'share')
      if (e.status !== 'draft' && e.status !== 'open') throw new ConflictException('Înregistrarea s-a închis pentru acest scrutin')
      // scrutin „doar NFC”: un MRZ citit optic (care poate fi și printat) nu ajunge
      if (e.require_nfc && method !== 'nfc') throw new ForbiddenException('Acest scrutin acceptă doar înregistrarea cu cartea electronică (NFC)')
      // amprenta CNP-ului: la protocolul 2, un pseudonim diferit la fiecare scrutin
      const hmac = cnpFingerprint(this.config.cnpHmacKey, { id: electionId, protocolVersion: e.protocol_version }, cnp)
      // semnătura autorității: cheia ei trebuie să fie chiar cea publicată pe scrutin
      let registrarSignature: string | null = null
      if (e.registrar_pubkey) {
        if (!this.config.registrarSecretKey) throw new ServiceUnavailableException('Autoritatea de înregistrare nu e configurată pe acest server')
        if (this.config.registrarPublicKey !== e.registrar_pubkey) {
          throw new ConflictException('Cheia autorității de înregistrare diferă de cea publicată pe scrutin; înregistrarea nu se poate semna')
        }
        registrarSignature = signRegistration(this.config.registrarSecretKey, electionId, credentialPubkey)
      }
      // eligibil? deja înregistrat (și cu ce credential)? a votat cu el? într-un singur drum până la bază
      const { rows: state } = await client.query<{ eligible: boolean; credential_pubkey: string | null; trust_level: TrustLevel | null; voted: boolean }>(
        `SELECT
           EXISTS (SELECT 1 FROM eligible_voters WHERE election_id = $1 AND cnp_hmac = $2) AS eligible,
           r.credential_pubkey, r.trust_level,
           EXISTS (SELECT 1 FROM ballots b WHERE b.election_id = $1 AND b.credential_pubkey = r.credential_pubkey) AS voted
         FROM (SELECT 1) AS one LEFT JOIN registrations r ON r.election_id = $1 AND r.cnp_hmac = $2`,
        [electionId, hmac],
      )
      const s = state[0]
      if (!s.eligible) throw new ForbiddenException('CNP-ul nu figurează în lista alegătorilor eligibili')

      // persoana e deja înregistrată: re-înregistrare doar dacă n-a votat și nu coboară nivelul de încredere
      let replacedPrevious = false
      if (s.credential_pubkey && s.trust_level) {
        if (s.voted) throw new ConflictException('Persoana a votat deja; credentialul nu mai poate fi înlocuit')
        if (TRUST_RANK[trustLevel] < TRUST_RANK[s.trust_level]) {
          throw new ConflictException('Înregistrarea existentă are un nivel de încredere mai mare (NFC); reînregistrează-te tot prin NFC')
        }
        // înregistrarea veche și provocările ei de autentificare dispar împreună
        await client.query(
          `WITH gone AS (DELETE FROM registrations WHERE election_id = $1 AND cnp_hmac = $2 RETURNING credential_pubkey)
           DELETE FROM auth_challenges WHERE election_id = $1 AND credential_pubkey IN (SELECT credential_pubkey FROM gone)`,
          [electionId, hmac],
        )
        replacedPrevious = true
      }

      try {
        const { rows } = await client.query<{ registered_at: Date }>(
          `INSERT INTO registrations (election_id, cnp_hmac, credential_pubkey, method, trust_level, registrar_signature)
           VALUES ($1, $2, $3, $4, $5, $6) RETURNING registered_at`,
          [electionId, hmac, credentialPubkey, method, trustLevel, registrarSignature],
        )
        // în jurnal intră doar credentialul și metoda, nu și HMAC-ul (care ar lega credentialul de persoană)
        await this.audit.log('alegător', replacedPrevious ? 'voter.reregister' : 'voter.register', electionId, { credentialPubkey, method, ...extra }, client)
        const registration: Registration = {
          electionId,
          credentialPubkey,
          method,
          trustLevel,
          registeredAt: rows[0].registered_at.toISOString(),
          ...(chipCheck ? { chipCheck } : {}),
        }
        return replacedPrevious ? { ...registration, replacedPrevious } : registration
      } catch (err) {
        if (isUniqueViolation(err, 'registrations_election_id_cnp_hmac_key')) throw new ConflictException('Persoana este deja înregistrată la acest scrutin')
        if (isUniqueViolation(err, 'registrations_election_id_credential_pubkey_key')) throw new ConflictException('Credentialul este deja folosit')
        throw err
      }
    })
  }
}

interface ChipInput {
  dg14?: Uint8Array
  dg15?: Uint8Array
  aaChallenge?: Uint8Array
  aaSignature?: Uint8Array
  /** Ce spune aplicația despre Chip Authentication (pe care serverul nu o poate reface). */
  chipAuthentication?: string
  /** Provocarea serverului pe care a semnat-o cipul (`requestNfcChallenge`). */
  aaChallengeId?: string
}

/** Dovezile anti-clonare din cerere (toate opționale; profilurile mai vechi nu le au). */
function chipEvidence(value: unknown): ChipInput {
  if (value === undefined || value === null) return {}
  const input = obj(value, 'chip')
  const bytes = (field: string, max: number) => {
    const v = input[field]
    if (v === undefined || v === null || v === '') return undefined
    try {
      return base64ToBytes(str(v, field, { max }))
    } catch (err) {
      if (err instanceof Error && 'getStatus' in err) throw err
      throw bad(`chip.${field} trebuie trimis în base64`)
    }
  }
  const status = typeof input.chipAuthentication === 'string' ? input.chipAuthentication : undefined
  const challengeId =
    input.aaChallengeId === undefined || input.aaChallengeId === null ? undefined : str(input.aaChallengeId, 'chip.aaChallengeId', { max: 64 })
  return {
    dg14: bytes('dg14', 8000),
    dg15: bytes('dg15', 4000),
    aaChallenge: bytes('aaChallenge', 100),
    aaSignature: bytes('aaSignature', 2000),
    chipAuthentication: status,
    aaChallengeId: challengeId,
  }
}

/**
 * Cum se știe că cipul e cel original. Active Authentication o verifică serverul (o semnătură greșită
 * oprește înregistrarea: e semnul unei copii); Chip Authentication o face telefonul, iar serverul o
 * acceptă doar dacă DG14 (cheia cipului) a trecut prin Passive Authentication.
 */
function checkChip(chip: ChipInput): ChipCheck | null {
  if (chip.dg15 && chip.aaChallenge && chip.aaSignature) {
    const aa = verifyActiveAuthentication({ dg15: chip.dg15, dg14: chip.dg14, challenge: chip.aaChallenge, signature: chip.aaSignature })
    if (aa.ok) return 'active-authentication'
    if (aa.definitive) throw bad(`Semnătura cipului (Active Authentication) nu e validă: ${aa.reason}. Datele pot fi copiate pe alt cip.`)
  }
  if (chip.dg14 && chip.chipAuthentication === 'ok') return 'chip-authentication'
  return null
}
