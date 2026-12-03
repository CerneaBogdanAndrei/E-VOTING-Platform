// npm run registrar-key -w @evoting/backend: cheile autorității de înregistrare.
// Cu REGISTRAR_SECRET_KEY în mediu, afișează cheia ei publică (pentru REGISTRAR_PUBLIC_KEY a urnei);
// fără, generează o pereche nouă. Cheia secretă stă doar la autoritate, niciodată la urnă sau în Git.

import { randomBytes } from 'node:crypto'
import { credentialPublicKey } from '@evoting/crypto'

const existing = process.env.REGISTRAR_SECRET_KEY?.trim().toLowerCase()
const secret = existing || randomBytes(32).toString('hex')
if (!/^[0-9a-f]{64}$/.test(secret)) {
  console.error('REGISTRAR_SECRET_KEY trebuie să aibă exact 32 de octeți, în hex')
  process.exit(1)
}
if (!existing) console.log(`REGISTRAR_SECRET_KEY=${secret}   # doar pentru autoritatea de înregistrare`)
console.log(`REGISTRAR_PUBLIC_KEY=${credentialPublicKey(secret)}   # pentru urnă (EVOTING_ROLE=ballot-box)`)
