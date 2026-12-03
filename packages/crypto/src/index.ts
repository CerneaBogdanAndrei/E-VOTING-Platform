export * from './types.js'
export { canonicalJson, isHex, bytesToHex, hexToBytes } from './encoding.js'
export { sha256Hex, hmacSha256Hex, hashObject, cnpHmac, hashToScalar } from './hash.js'
export { G, Q, CryptoFormatError, pointFromHex, pointToHex, scalarFromHex, scalarToHex, randomScalar, encodeSmall } from './group.js'
export { encrypt, preparePublicKey, decodeCiphertext, encodeCiphertext, addCiphertexts, decryptToPoint } from './elgamal.js'
export { DOMAIN, proveEqualLogs, verifyEqualLogs, proveSchnorr, verifySchnorr, proveZeroOne, verifyZeroOne } from './proofs.js'
export {
  generateCredential,
  credentialPublicKey,
  isCredentialPubkey,
  signMessage,
  verifySignature,
  authMessage,
  registrationMessage,
  signRegistration,
  verifyRegistration,
  type CredentialKeyPair,
} from './credential.js'
export {
  encryptBallot,
  verifyBallot,
  verifyBallotProofs,
  verifyBallotSignature,
  auditBallot,
  contestLayout,
  contestRanges,
  ballotDigest,
  ballotHash,
  ballotSignatureMessage,
  type BallotSecrets,
  type EncryptedBallot,
  type BallotCheck,
  type AuditCheck,
} from './ballot.js'
export {
  generateTrusteeKey,
  verifyTrusteeKey,
  combinePublicKeys,
  partialDecrypt,
  verifyPartialDecryption,
  type TrusteeKeyPair,
  type PartialCheck,
} from './trustee.js'
export {
  GENESIS_HASH,
  genesisHash,
  computeEntryHash,
  appendEntry,
  entryToBallot,
  checkOwnEntry,
  countedEntries,
  normalizeTrackingCode,
  type EntryCheck,
} from './board.js'
export {
  DKG_DOMAIN,
  checkThreshold,
  dealShares,
  checkDealing,
  openShare,
  makeComplaint,
  checkComplaint,
  verificationKey,
  thresholdKey,
  lagrangeCoefficients,
  type DkgParticipant,
  type DkgDealing,
  type DkgComplaint,
  type OpenedShare,
} from './dkg.js'
export { computeAggregate, sumAggregates, babyStepGiantStep, combinePartialDecryptions } from './tally.js'
export {
  sequentialWork,
  createParallelWork,
  handleWorkRequest,
  checkSignatures,
  checkProofs,
  type BallotWork,
  type ParallelWork,
  type ParallelOptions,
  type WorkerPort,
  type WorkRequest,
  type WorkResponse,
  type WorkProgress,
} from './parallel.js'
export {
  verifyElection,
  STEP_TITLES,
  type AuditBundle,
  type VerificationReport,
  type VerificationStep,
  type VerifyOptions,
  type StepId,
  type StepStatus,
  type Failure,
} from './verify.js'
