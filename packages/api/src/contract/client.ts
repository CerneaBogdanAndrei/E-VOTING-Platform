// Interfața comună a clientului API. Clientul HTTP și serverul integrat o
// implementează identic, deci ecranele nu știu cu care vorbesc.

import type { Ballot, BoardEntry, DkgComplaint, DkgDealing, PartialDecryption, TrusteePublicKey } from '@evoting/crypto'
import type { AdminCheck, AdminSession, CommissionMember, CreateMemberInput, CreatedMember, PendingAction, RequestActionInput } from './admin.js'
import type { AuditedBallot, AuditedBallotInput } from '../audited-ballot.js'
import type { HealthInfo } from './system.js'
import type { AuditBundleResponse, AuditLogEntry, BoardHead, BoardPage, ElectionResult, TallyInfo } from './board.js'
import type {
  CreateElectionInput,
  CreatedElection,
  Election,
  ElectronicVotersResult,
  EligibleImportResult,
  EligibleRemoveResult,
  UpdateElectionInput,
} from './election.js'
import type { AuthChallenge, AuthSession, BallotReceipt, NfcChallenge, PublicRegistration, RegisterNfcInput, RegisterOcrInput, Registration } from './voter.js'

export interface ApiClient {
  /** Starea serverului și versiunile lui (protocolul, versiunea minimă a aplicației, versiunea serverului). */
  health(): Promise<HealthInfo>
  // public
  listElections(): Promise<Election[]>
  getElection(id: string): Promise<Election>
  /** Tot board-ul. Pentru afișare, `getBoardPage`. */
  getBoard(id: string): Promise<BoardEntry[]>
  /** O pagină din board (cele mai noi intrări primele). */
  getBoardPage(id: string, page: number, size: number): Promise<BoardPage>
  /** 404 dacă nu există niciun buletin cu acest cod. */
  findBallot(id: string, trackingCode: string): Promise<BoardEntry>
  /** Intrarea votată de un credential (chitanța pierdută se recuperează așa); 404 dacă n-a votat. */
  findBallotByCredential(id: string, credentialPubkey: string): Promise<BoardEntry>
  getBoardHead(id: string): Promise<BoardHead>
  getRegistrations(id: string): Promise<PublicRegistration[]>
  getTally(id: string): Promise<TallyInfo>
  /** 404 până la publicarea rezultatului. */
  getResult(id: string): Promise<ElectionResult>
  getAuditBundle(id: string): Promise<AuditBundleResponse>
  /** Un buletin auditat (Benaloh), după codul lui scurt; 404 dacă nu există. */
  getAuditedBallot(id: string, code: string): Promise<AuditedBallot>

  // comisia (cer token de comisie; rolul `observator` doar citește)
  createElection(input: CreateElectionInput): Promise<CreatedElection>
  /** Doar în `draft`. */
  updateElection(id: string, input: UpdateElectionInput): Promise<Election>
  /** Doar în `draft`: șterge scrutinul cu candidații, trustees, eligibilii și înregistrările lui. */
  deleteElection(id: string): Promise<void>
  /** În `draft` sau `open`. */
  importEligible(id: string, csv: string): Promise<EligibleImportResult>
  /** În `draft` sau `open`: scoate CNP-urile din listă (și înregistrarea lor, dacă n-au votat). */
  removeEligible(id: string, csv: string): Promise<EligibleRemoveResult>
  /**
   * Doar după închiderea votului electronic (`closed` sau `tallied`), doar rolul `comisie`: care dintre CNP-urile
   * din CSV au votat electronic (lista de la secție, ca nimeni să nu voteze de două ori).
   */
  checkElectronicVoters(id: string, csv: string): Promise<ElectronicVotersResult>
  openElection(id: string): Promise<Election>
  closeElection(id: string): Promise<Election>
  /** Scrutin deschis sau închis (înainte de rezultat): devine `cancelled`, cu motivul dat; nu se mai votează și nu se numără. */
  cancelElection(id: string, reason: string): Promise<Election>
  /**
   * GDPR: după rezultat (sau anulare) și perioada de contestații, șterge definitiv lista de eligibili și legătura
   * persoană–credential; registrul rămâne verificabil. `confirm` repetă ID-ul scrutinului. Doar rolul `comisie`.
   */
  purgeIdentityData(id: string, confirm: string): Promise<Election>
  getAuditLog(id: string): Promise<AuditLogEntry[]>
  /** Confirmarea dublă: cererile de închidere, anulare sau ștergere a datelor ale unui scrutin (cele noi primele). */
  listActions(id: string): Promise<PendingAction[]>
  /** Un membru cere o acțiune ireversibilă; alt membru o aprobă sau o respinge. Doar rolul `comisie`. */
  requestAction(id: string, input: RequestActionInput): Promise<PendingAction>
  /** Al doilea membru (altă identitate decât cel care a cerut) aprobă: acțiunea se execută. */
  approveAction(id: string, actionId: string): Promise<Election>
  /** Al doilea membru respinge, sau cel care a cerut își retrage cererea. */
  rejectAction(id: string, actionId: string): Promise<PendingAction>
  /** Intrarea în panou: token-ul membrului (sau ADMIN_TOKEN) pentru o sesiune cu expirare; 401 dacă e greșit. */
  adminLogin(token: string): Promise<AdminSession>
  /** Ieșirea: sesiunea curentă nu mai e acceptată. */
  adminLogout(): Promise<void>
  /** Cine e autentificat (și dacă serverul cere confirmarea dublă); 401 dacă sesiunea e greșită sau a expirat. */
  checkAdmin(): Promise<AdminCheck>
  listMembers(): Promise<CommissionMember[]>
  createMember(input: CreateMemberInput): Promise<CreatedMember>
  revokeMember(id: string): Promise<void>

  // trustees (cer token-ul trustee-ului)
  /** Protocolul 2: angajamentul cheii, înaintea cheii (după ce l-au trimis toți, se trimite cheia). */
  commitTrusteeKey(id: string, token: string, input: { trusteeId: string; commitment: string }): Promise<Election>
  submitTrusteeKey(id: string, token: string, key: TrusteePublicKey): Promise<Election>
  /** t-din-n, runda a doua: angajamentele și părțile criptate, după ce toți și-au trimis cheia. */
  submitTrusteeDealing(id: string, token: string, dealing: DkgDealing): Promise<Election>
  /** t-din-n, runda a treia: părțile primite sunt corecte, sau o contestație verificabilă împotriva unui trustee. */
  confirmTrusteeShares(id: string, token: string, input: { ok: true } | { complaint: DkgComplaint }): Promise<Election>
  submitPartialDecryption(id: string, token: string, partial: PartialDecryption): Promise<Election>

  // alegătorul
  registerOcr(id: string, input: RegisterOcrInput): Promise<Registration>
  registerNfc(id: string, input: RegisterNfcInput): Promise<Registration>
  /**
   * Provocarea pentru Active Authentication, cerută chiar înaintea citirii cipului: cipul o semnează, iar semnătura
   * (cu `chip.aaChallengeId`) se trimite la `registerNfc`. Doar la scrutinele în configurare sau cu votul deschis.
   */
  requestNfcChallenge(id: string): Promise<NfcChallenge>
  authChallenge(id: string, credentialPubkey: string): Promise<AuthChallenge>
  authVerify(challengeId: string, signature: string): Promise<AuthSession>
  castBallot(id: string, ballot: Ballot, sessionToken: string): Promise<BallotReceipt>
  /** Publică un buletin auditat (cu r-urile), ca să fie verificat pe alt dispozitiv; întoarce codul lui scurt. */
  publishAuditedBallot(id: string, input: AuditedBallotInput): Promise<AuditedBallot>
}
