#!/usr/bin/env node
// CLI-ul trustee-ului. Cheia secretă xᵢ se generează și rămâne pe calculatorul
// trustee-ului, într-un fișier local (opțional criptat cu parolă); serverul primește doar Yᵢ și dovezile.
//
//   evoting-trustee keygen  --api URL --election ID --trustee ID --token TOKEN [--out FIȘIER] [--encrypt | --password P] [--no-wait]
//   evoting-trustee reveal  --key FIȘIER --token TOKEN        (protocolul 2: cheia, după toate angajamentele)
//   evoting-trustee share   --key FIȘIER --token TOKEN        (doar t-din-n: runda a doua)
//   evoting-trustee confirm --key FIȘIER --token TOKEN        (doar t-din-n: runda a treia)
//   evoting-trustee decrypt --key FIȘIER --token TOKEN [--api URL] [--password P]
//   evoting-trustee decrypt --bundle PACHET [--password P]    (toți trustees din pachetul ceremoniei automate)
//   evoting-trustee status  --api URL --election ID
//
// Comenzile sunt în commands/, fișierul de cheie în key-file.ts, parola în password.ts.

import { parseArgs } from 'node:util'
import { createHttpClient } from '@evoting/api'
import { decrypt } from './commands/decrypt.js'
import { confirm, share } from './commands/dkg.js'
import { keygen } from './commands/keygen.js'
import { reveal } from './commands/reveal.js'
import { status } from './commands/status.js'
import { CliExit, die, errorLine } from './output.js'

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    api: { type: 'string', default: process.env.EVOTING_API ?? 'http://localhost:3000' },
    election: { type: 'string' },
    trustee: { type: 'string' },
    token: { type: 'string', default: process.env.TRUSTEE_TOKEN },
    key: { type: 'string' },
    bundle: { type: 'string' },
    out: { type: 'string' },
    'no-wait': { type: 'boolean' },
    'wait-minutes': { type: 'string' },
    'tsa-ca': { type: 'string', multiple: true },
    encrypt: { type: 'boolean' },
    password: { type: 'string' },
    help: { type: 'boolean', short: 'h' },
  },
})

const HELP = `CLI trustee – vot electronic verificabil

  keygen   Generează local cheia xᵢ și o salvează într-un fișier. La scrutinele noi (protocolul 2) publică întâi
           angajamentul cheii, așteaptă angajamentele celorlalți trustees, apoi trimite Yᵢ cu dovada Schnorr.
           --api URL --election ID --trustee ID --token TOKEN [--out FIȘIER]
           --encrypt            cere o parolă și criptează cheia în fișier (scrypt + AES-256-GCM, metadatele ca AAD)
           --password PAROLA    aceeași, fără întrebare (sau variabila TRUSTEE_KEY_PASSWORD)
           --no-wait            doar angajamentul; cheia se trimite apoi cu „reveal”
           --wait-minutes N     cât așteaptă angajamentele celorlalți (implicit 60)
  reveal   Protocolul 2: trimite Yᵢ din fișierul de cheie, după ce toți trustees și-au publicat angajamentul.
           --key FIȘIER --token TOKEN [--api URL] [--password PAROLA]
  share    Doar la pragul t-din-n, după ce toți au rulat keygen: trimite angajamentele și părțile criptate.
           --key FIȘIER --token TOKEN [--api URL] [--password PAROLA]
  confirm  Doar la t-din-n, după ce toți au rulat share: verifică părțile primite și confirmă
           (sau depune automat contestația împotriva celui care a trimis o parte greșită).
           --key FIȘIER --token TOKEN [--api URL] [--password PAROLA]
  decrypt  După închiderea votului: verifică registrul, cheile, jurnalul și agregatul, apoi trimite decriptarea parțială.
           --key FIȘIER --token TOKEN [--api URL] [--password PAROLA]
           --bundle PACHET [--password PAROLA]   pentru toți trustees din pachetul ceremoniei automate (panoul comisiei)
           --tsa-ca FIȘIER      încă o rădăcină de încredere pentru marca de timp a registrului (PEM)
  status   Arată starea scrutinului și a trustees.
           --api URL --election ID

Token-ul se poate da și prin variabila de mediu TRUSTEE_TOKEN.`

const api = values.api!

try {
  const [command] = positionals
  if (values.help || !command) console.log(HELP)
  else if (command === 'keygen')
    await keygen(createHttpClient(api), {
      ...values,
      api,
      wait: !values['no-wait'],
      waitMinutes: values['wait-minutes'] ? Number(values['wait-minutes']) : undefined,
    })
  else if (command === 'reveal')
    await reveal({
      ...values,
      api: process.argv.includes('--api') ? api : undefined,
      waitMinutes: values['wait-minutes'] ? Number(values['wait-minutes']) : undefined,
    })
  else if (command === 'decrypt') await decrypt({ ...values, api: process.argv.includes('--api') ? api : undefined, tsaCa: values['tsa-ca'] })
  else if (command === 'share') await share({ ...values, api: process.argv.includes('--api') ? api : undefined })
  else if (command === 'confirm') await confirm({ ...values, api: process.argv.includes('--api') ? api : undefined })
  else if (command === 'status') await status(createHttpClient(api), values.election)
  else die(`comandă necunoscută: ${command}\n\n${HELP}`)
} catch (err) {
  if (!(err instanceof CliExit)) errorLine(err instanceof Error ? err.message : String(err))
  process.exitCode = err instanceof CliExit ? err.code : 1
}
