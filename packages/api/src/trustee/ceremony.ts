// Pașii trustees, comuni CLI-ului (un trustee pe calculatorul lui) și panoului comisiei (ceremonia automată,
// în browser, pentru toți trustees deodată). Serverul nu vede niciodată cheile secrete: totul se calculează
// la cel care le ține, iar serverul primește doar angajamentele, cheile publice, părțile criptate și decriptările
// parțiale, fiecare cu dovada ei.
//
//   protocolul 2: angajament → (toți) → cheie Yᵢ → (t-din-n: părți → confirmări) → … → decriptare parțială

import {
  dealShares,
  generateTrusteeKey,
  keyCommitment,
  makeComplaint,
  openShare,
  partialDecrypt,
  thresholdKey,
  verifyElection,
  type ChaumPedersenProof,
  type DkgDealing,
  type DkgParticipant,
  type TrusteeKeyPair,
  type VerificationReport,
  type VerifyOptions,
} from '@evoting/crypto'
import type { ApiClient, AuditBundleResponse, Election, TrusteeToken } from '../contract/index.js'
import { KEY_BUNDLE_FORMAT, sealKeyFile, type OpenedKeyFile, type TrusteeKeyBundle } from './keyfile.js'

/** Trustees în ordinea indicilor 1…n, cum îi vede protocolul t-din-n. */
export const participantsOf = (e: Pick<Election, 'trustees'>): DkgParticipant[] =>
  e.trustees.map((t, k) => ({ trusteeId: t.id, index: k + 1, publicKeyShare: t.publicKeyShare ?? '' }))

export const dealingsOf = (e: Pick<Election, 'trustees'>): DkgDealing[] => e.trustees.filter((t) => t.dkg).map((t) => ({ trusteeId: t.id, ...t.dkg! }))

/** O cheie nouă de trustee, cu dovada și angajamentul ei (protocolul 2). */
export function newTrusteeKey(electionId: string, trusteeId: string): { keyPair: TrusteeKeyPair; keyProof: ChaumPedersenProof; commitment: string } {
  const { keyPair, publicKey } = generateTrusteeKey(electionId, trusteeId)
  return { keyPair, keyProof: publicKey.proof, commitment: keyCommitment(electionId, publicKey) }
}

/** Trimite cheia publică (dezvăluirea). La protocolul 2, după ce toți și-au publicat angajamentul. */
export const revealKey = (api: ApiClient, electionId: string, token: string, key: { keyPair: TrusteeKeyPair; keyProof: ChaumPedersenProof }) =>
  api.submitTrusteeKey(electionId, token, { trusteeId: key.keyPair.trusteeId, publicKeyShare: key.keyPair.publicKeyShare, proof: key.keyProof })

/**
 * Cheile tuturor trustees dintr-o dată, fără pachet: întâi angajamentele (protocolul 2), apoi cheile. Pentru
 * simulator și teste, care țin cheile secrete în memorie. Întoarce perechile de chei, în ordinea token-urilor.
 */
export async function submitAllTrusteeKeys(
  api: ApiClient,
  electionId: string,
  tokens: Pick<TrusteeToken, 'trusteeId' | 'token'>[],
): Promise<{ election: Election; keys: TrusteeKeyPair[] }> {
  let election = await api.getElection(electionId)
  const keys = tokens.map((t) => ({ token: t.token, ...newTrusteeKey(electionId, t.trusteeId) }))
  if (election.protocolVersion >= 2) {
    for (const k of keys) election = await api.commitTrusteeKey(electionId, k.token, { trusteeId: k.keyPair.trusteeId, commitment: k.commitment })
  }
  for (const k of keys) election = await revealKey(api, electionId, k.token, k)
  return { election, keys: keys.map((k) => k.keyPair) }
}

export type CeremonyStep = 'chei' | 'angajamente' | 'dezvaluiri' | 'parti' | 'confirmari' | 'pachet'

/**
 * Ceremonia automată: generează cheile tuturor trustees, publică angajamentele, apoi cheile, iar la t-din-n
 * trimite și confirmă părțile, totul cu token-urile lor. Întoarce pachetul cu toate fișierele de cheie,
 * criptate cu parola dată (cu token-urile înăuntru, ca decriptarea să se poată face tot automat).
 *
 * Atenție: cine are pachetul și parola are toate cheile, deci poate decripta orice buletin. E modul rapid,
 * pentru o comisie care își asumă asta (demonstrații, alegeri mici); separarea reală înseamnă ca fiecare trustee
 * să-și genereze cheia pe calculatorul lui, cu CLI-ul.
 */
export async function runKeyCeremony(
  api: ApiClient,
  election: Election,
  tokens: TrusteeToken[],
  options: { password: string; apiUrl: string; onStep?: (step: CeremonyStep, done: number, total: number) => void },
): Promise<{ election: Election; bundle: TrusteeKeyBundle }> {
  if (election.status !== 'draft') throw new Error('Cheile se generează doar cât scrutinul e în configurare')
  if (election.trustees.some((t) => t.publicKeyShare || t.keyCommitment)) {
    throw new Error('Unii trustees și-au trimis deja cheia sau angajamentul: ceremonia automată merge doar pentru un scrutin fără chei')
  }
  const tokenOf = new Map(tokens.map((t) => [t.trusteeId, t.token]))
  const missing = election.trustees.filter((t) => !tokenOf.has(t.id))
  if (missing.length) throw new Error(`Lipsesc token-urile pentru ${missing.map((t) => t.name).join(', ')}`)
  const step = options.onStep ?? (() => undefined)
  const n = election.trustees.length

  const keys = election.trustees.map((t, k) => {
    step('chei', k, n)
    return newTrusteeKey(election.id, t.id)
  })
  step('chei', n, n)
  let current = election
  if (election.protocolVersion >= 2) {
    for (const [k, key] of keys.entries()) {
      step('angajamente', k, n)
      current = await api.commitTrusteeKey(election.id, tokenOf.get(key.keyPair.trusteeId)!, { trusteeId: key.keyPair.trusteeId, commitment: key.commitment })
    }
    step('angajamente', n, n)
  }
  for (const [k, key] of keys.entries()) {
    step('dezvaluiri', k, n)
    current = await revealKey(api, election.id, tokenOf.get(key.keyPair.trusteeId)!, key)
  }
  step('dezvaluiri', n, n)

  const threshold = current.threshold
  if (threshold !== null) {
    const participants = participantsOf(current)
    for (const [k, key] of keys.entries()) {
      step('parti', k, n)
      current = await api.submitTrusteeDealing(election.id, tokenOf.get(key.keyPair.trusteeId)!, dealShares(election.id, key.keyPair, threshold, participants))
    }
    step('parti', n, n)
    for (const [k, key] of keys.entries()) {
      step('confirmari', k, n)
      const self = participants[k]
      for (const [i, dealer] of participants.entries()) {
        const t = current.trustees[i]
        const opened = openShare(election.id, key.keyPair, self, dealer, { trusteeId: t.id, ...t.dkg! })
        if (!opened.ok) {
          await api.confirmTrusteeShares(election.id, tokenOf.get(key.keyPair.trusteeId)!, { complaint: makeComplaint(election.id, key.keyPair, dealer) })
          throw new Error(`Partea primită de la ${t.name} nu corespunde angajamentelor; contestația a fost depusă`)
        }
      }
      current = await api.confirmTrusteeShares(election.id, tokenOf.get(key.keyPair.trusteeId)!, { ok: true })
    }
    step('confirmari', n, n)
  }

  const createdAt = new Date().toISOString()
  const files = []
  for (const [k, key] of keys.entries()) {
    step('pachet', k, n)
    files.push(
      await sealKeyFile(
        { keyPair: key.keyPair, keyProof: key.keyProof, api: options.apiUrl, token: tokenOf.get(key.keyPair.trusteeId), createdAt },
        options.password,
      ),
    )
  }
  step('pachet', n, n)
  const bundle: TrusteeKeyBundle = {
    format: KEY_BUNDLE_FORMAT,
    version: 1,
    electionId: election.id,
    electionTitle: election.title,
    api: options.apiUrl,
    createdAt,
    keys: files,
  }
  return { election: current, bundle }
}

export class TrusteeCheckError extends Error {
  constructor(
    message: string,
    readonly report: VerificationReport,
  ) {
    super(message)
  }
}

/**
 * Decriptarea parțială a unui trustee. Trustee-ul nu decriptează orbește: verifică întâi registrul, cheile și că
 * agregatul publicat e suma buletinelor (altfel un server rău-intenționat i-ar putea cere să decripteze un buletin
 * individual). La t-din-n, decriptează cu partea x'ⱼ refăcută din părțile primite, verificată față de Y'ⱼ.
 */
export async function decryptAsTrustee(
  api: ApiClient,
  key: OpenedKeyFile,
  token: string,
  options: { bundle?: AuditBundleResponse; verify?: VerifyOptions } = {},
): Promise<{ election: Election; report: VerificationReport }> {
  const bundle = options.bundle ?? (await api.getAuditBundle(key.keyPair.electionId))
  const e = bundle.election
  if (e.status !== 'closed') throw new Error('Decriptarea se face doar după închiderea votului, înainte de publicarea rezultatului')
  const me = e.trustees.find((t) => t.id === key.keyPair.trusteeId)
  if (!me) throw new Error('Cheia nu aparține unui trustee al acestui scrutin')
  if (me.publicKeyShare !== key.keyPair.publicKeyShare) throw new Error('Cheia publică din fișier diferă de cea înregistrată pe server')
  if (me.partialDecryptionSubmitted) throw new Error('Decriptarea parțială a fost deja trimisă')
  const report = await verifyElection({ ...bundle, result: null }, options.verify)
  const failed = report.steps.filter((s) => s.status === 'fail' && s.id !== 'decryption')
  if (failed.length) throw new TrusteeCheckError(`Verificarea a picat (${failed.map((s) => s.title).join('; ')}): decriptarea parțială nu se trimite`, report)
  const share =
    e.threshold === null
      ? key.keyPair
      : { ...key.keyPair, secretKey: thresholdKey(e.id, key.keyPair, participantsOf(e), dealingsOf(e)).secretKey, publicKeyShare: me.verificationKey! }
  const partial = partialDecrypt(share, bundle.tally.aggregate!)
  return { election: await api.submitPartialDecryption(e.id, token, partial), report }
}
