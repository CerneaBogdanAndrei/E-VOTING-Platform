// Hermes nu are crypto.getRandomValues; @noble/* și serverul integrat au nevoie
// de el pentru chei, r-urile din criptare și nonce-urile dovezilor. Se importă
// primul, înaintea oricărui cod care generează numere aleatoare.
import * as ExpoCrypto from 'expo-crypto'
import { installCrashHandler } from './crash'

// o eroare fatală apare pe ecranul de eroare în loc să închidă aplicația (lib/crash.tsx); tot de aici, ca să
// prindă și erorile din codul care se încarcă la pornire
installCrashHandler()

const g = globalThis as unknown as { crypto?: { getRandomValues?: unknown } }
if (typeof g.crypto?.getRandomValues !== 'function') {
  g.crypto = { ...(g.crypto ?? {}), getRandomValues: ExpoCrypto.getRandomValues }
}
