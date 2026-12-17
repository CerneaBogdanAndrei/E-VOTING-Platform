// @evoting/api: contractul HTTP, clientul, serverul integrat, identitatea (CNP, MRZ, DG1),
// pașii alegătorului și formatările comune. Folosit de web, mobil, backend, CLI-uri și teste.
//
//   contract/   tipurile cererilor și răspunsurilor, ApiError, interfața ApiClient
//   client/     clientul HTTP real
//   mock/       serverul integrat (în aplicație sau în browser), cu criptografie reală
//   identity/   CNP, MRZ (ICAO 9303) și DG1 de pe cipul CEI
//   voter.ts    autentificare, criptare, trimitere, verificarea propriului vot
//   format.ts   etichete și formatări (date, hash-uri, procente, durate)

export * from './contract/index.js'
export { PRIVACY_SECTIONS, type PrivacySection } from './privacy.js'
export { appCompatibility, compareVersions, LATEST_APK_URL, PROTOCOL_VERSION, VERSION, type AppCompatibility } from './version.js'
export { finalCheck, type FinalCheck, type FinalCheckStatus } from './final-check.js'
export {
  buildResultExport,
  resultExportCsv,
  resultExportFileName,
  resultExportJson,
  RESULT_EXPORT_FORMAT,
  type ResultExport,
  type ResultExportOption,
} from './result-export.js'
export { createHttpClient, DEFAULT_TIMEOUT_MS, type HttpClientOptions } from './client/http.js'
export { fetchAuditBundleStream } from './client/stream.js'
export { createMockBackend, type MockTools, type MockOptions, type MockStorage, type SavedState } from './mock/index.js'
export { DEMO_ADMIN_TOKEN } from './mock/contract-helpers.js'
export { checkCnp, cnpBirthDate, isValidCnp, generateCnp, parseCnpList, parseCnpRows, type CnpCheck } from './identity/cnp.js'
export { parseMrz, normalizeMrzLines, mrzCheckDigit, type MrzData, type MrzCheck, type MrzFormat } from './identity/mrz.js'
export { buildTd1, buildTd2, type MrzInput } from './identity/mrz-build.js'
export { mrzFromDg1, dg1FromMrz, base64ToBytes, bytesToBase64 } from './identity/dg1.js'
export { chipSummary, chipCheckLabel, type ChipSummary } from './identity/chip.js'
export {
  authenticate,
  electionParams,
  prepareBallot,
  submitBallot,
  recoverReceipt,
  verifyOwnBallot,
  type VoterCredential,
  type OwnBallotCheck,
} from './voter.js'
export * from './format.js'
export { buildBallot, contestGroups, contestSizes, contestsInput, MAX_CONTESTS, type ContestGroup } from './contests.js'
export { parseThreshold, thresholdLabel } from './threshold.js'
export { runBallotBenchmark, timingStats, type BenchmarkOptions, type BenchmarkResult, type TimingStats } from './benchmark.js'
export { createUseAsync, type AsyncState, type ReactHooks } from './use-async.js'
export { electronicVotersRefusal } from './electronic-voters.js'
export {
  AUDIT_CODE_ALPHABET,
  AUDIT_CODE_LENGTH,
  newAuditCode,
  normalizeAuditCode,
  formatAuditCode,
  parseAuditedBallot,
  type AuditedBallot,
  type AuditedBallotInput,
} from './audited-ballot.js'
export { ACTIVE_AUTHENTICATION_LABEL, ACTIVE_AUTHENTICATION_TEXT, parseActiveAuthentication } from './active-authentication.js'
export { DEFAULT_QUORUM, QUORUM_PRESETS, parseQuorum, quorumLabel, quorumRequired, quorumState, sameQuorum } from './quorum.js'
export {
  KEY_FILE_FORMAT,
  KEY_BUNDLE_FORMAT,
  sealKeyFile,
  openKeyFile,
  keyFileAad,
  isKeyFileEncrypted,
  isKeyBundle,
  type KeyFileMeta,
  type KeyFileSecret,
  type KeyFileV2,
  type KeyFileV3,
  type StoredKeyFile,
  type TrusteeKeyBundle,
  type OpenedKeyFile,
  type EncryptedSecret,
} from './trustee/keyfile.js'
export {
  participantsOf,
  dealingsOf,
  newTrusteeKey,
  revealKey,
  submitAllTrusteeKeys,
  runKeyCeremony,
  decryptAsTrustee,
  TrusteeCheckError,
  type CeremonyStep,
} from './trustee/ceremony.js'
