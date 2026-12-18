// Înscrierea la un scrutin „doar NFC”, cu cipul citit chiar acum: serverul dă un cod de 8 octeți, cipul îl semnează
// cu cheia lui secretă (Active Authentication), iar serverul verifică semnătura. Așa se vede că buletinul e chiar
// lângă telefon, nu o copie a datelor sau o semnătură veche. CAN-ul vine din profil (citit la creare); la profilurile
// mai vechi, se cere aici și se păstrează.

import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { ApiError, api } from '../../../api'
import { Button, Details, Field, H1, Loading, Notice, Screen, Step } from '../../../components/ui'
import { Text } from '../../../components/ui/Text'
import { friendlyError, friendlyNfcError } from '../../../lib/errors'
import { errorMessage } from '../../../lib/format'
import { nfcModule } from '../../../lib/native'
import { registerWithChipChallenge, useProfile } from '../../../lib/profile'
import { useSession } from '../../../lib/session'
import { makeStyles, mono } from '../../../lib/theme'
import { useAsync } from '../../../lib/useAsync'
import { useSecureScreen } from '../../../lib/secure-screen'

export default function ChipConfirmScreen() {
  // CNP-ul, cheile și chitanța nu apar în capturi de ecran sau în lista aplicațiilor recente
  useSecureScreen()
  const styles = useStyles()
  const { id, next } = useLocalSearchParams<{ id: string; next?: string }>()
  const election = useAsync(() => api.getElection(id), [id])
  const { identity, saveIdentity } = useProfile()
  const { update } = useSession(id)
  const [can, setCan] = useState(() => identity?.chip?.can ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const supported = !!nfcModule?.isSupported()

  if (!identity || !election.data) return <Loading />
  const e = election.data

  const read = async () => {
    const nfc = nfcModule
    if (!nfc) return
    setBusy(true)
    setError(undefined)
    try {
      if (!nfc.isEnabled()) throw new Error('NFC-ul e oprit. Pornește-l din setările rapide ale telefonului și încearcă din nou.')
      const result = await registerWithChipChallenge(api, e, (challenge) => nfc.readDocument(can, challenge))
      update({ credential: result.credential, registration: result.registration })
      // CAN-ul introdus acum (profil mai vechi) se păstrează, ca data viitoare să nu mai fie cerut
      if (identity.chip && identity.chip.can !== can) await saveIdentity({ ...identity, chip: { ...identity.chip, can } })
      if (next === 'vote') router.replace({ pathname: '/scrutin/[id]/vot', params: { id } })
      else router.back()
    } catch (err) {
      setError(err instanceof ApiError ? friendlyError(err) : friendlyNfcError(errorMessage(err)))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen
      footer={
        supported ? (
          <Button title={busy ? 'Ține telefonul lângă buletin…' : 'Citește cipul și înscrie-mă'} onPress={read} disabled={can.length !== 6} loading={busy} />
        ) : undefined
      }
    >
      <View style={{ gap: 8 }}>
        <H1>Confirmă cu cipul buletinului</H1>
        <Text style={styles.lead}>
          La „{e.title}”, cipul cărții tale de identitate semnează, chiar acum, un cod dat de server. Așa se vede că buletinul e la tine, nu o copie a datelor.
        </Text>
      </View>

      {!supported && (
        <Notice
          tone="warn"
          text={
            nfcModule
              ? 'Telefonul acesta nu are NFC, iar la acest scrutin cipul trebuie citit la înscriere.'
              : 'Citirea cipului merge doar în aplicația instalată pe un telefon Android cu NFC.'
          }
        />
      )}

      <Text style={styles.lead}>Pune buletinul pe masă și așază telefonul peste el, cu spatele pe buletin. Ține-l nemișcat câteva secunde.</Text>

      <Field
        label="CAN (codul de acces de pe buletin)"
        value={can}
        onChangeText={(v) => setCan(v.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad"
        maxLength={6}
        placeholder="6 cifre"
        hint={identity.chip?.can ? 'Păstrat în profil de la prima citire.' : 'Cele 6 cifre din colțul din dreapta-jos de pe fața buletinului.'}
        style={mono}
      />

      {error && <Notice tone="bad" text={error} />}

      <Details title="Ce se întâmplă la citire">
        <Step n={1} title="Codul serverului" text="Serverul dă 8 octeți aleatori, valabili 5 minute și doar pentru acest scrutin." />
        <Step n={2} title="Semnătura cipului" text="Cipul îi semnează cu cheia lui secretă, pusă de stat, care nu se poate copia (Active Authentication)." />
        <Step
          n={3}
          title="Verificarea pe server"
          text="Serverul verifică semnătura statului pe date (Passive Authentication) și semnătura cipului pe cod, apoi te înscrie cu o cheie nouă, doar pentru acest scrutin."
        />
      </Details>
    </Screen>
  )
}

const useStyles = makeStyles((colors) => ({
  lead: { fontSize: 16, lineHeight: 23, color: colors.ink2 },
}))
