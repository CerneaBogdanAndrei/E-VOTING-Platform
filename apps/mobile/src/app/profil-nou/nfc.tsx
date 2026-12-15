// Citirea cărții electronice de identitate: PACE cu CAN-ul, apoi DG1 (datele din MRZ) și SOD (semnătura
// statului). Serverul verifică SOD-ul la fiecare înscriere (Passive Authentication); poza (DG2) nu se citește.
// Apoi cipul își dovedește originalitatea (Chip Authentication sau Active Authentication), dacă le are.

import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { Text } from '../../components/ui/Text'
import { base64ToBytes, mrzFromDg1, parseMrz } from '../../api'
import { Button, Details, Field, LinkButton, Notice, Screen, Step } from '../../components/ui'
import { errorMessage } from '../../lib/format'
import { nfcModule } from '../../lib/native'
import { setPendingIdentity } from '../../lib/pending-identity'
import { identityFromMrz } from '../../lib/profile'
import { makeStyles, mono } from '../../lib/theme'

export default function NfcProfileScreen() {
  const styles = useStyles()
  const params = useLocalSearchParams<{ upgrade?: string; from?: string }>()
  const [can, setCan] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const supported = !!nfcModule?.isSupported()

  const read = async () => {
    if (!nfcModule) return
    setBusy(true)
    setError(undefined)
    try {
      if (!nfcModule.isEnabled()) throw new Error('NFC-ul e oprit. Pornește-l din setările rapide ale telefonului și încearcă din nou.')
      const { dg1, sod, chip } = await nfcModule.readDocument(can)
      const mrz = parseMrz(mrzFromDg1(base64ToBytes(dg1)))
      if (!mrz?.valid || !mrz.cnp) throw new Error('Datele de pe cip nu conțin un CNP valid.')
      setPendingIdentity(identityFromMrz(mrz, 'nfc', { dg1, sod, ...(chip ? { evidence: chip } : {}) }))
      router.push({ pathname: '/profil-nou/confirma', params })
    } catch (err) {
      setError(friendlyNfcError(errorMessage(err)))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen
      footer={
        supported ? (
          <Button title={busy ? 'Ține telefonul lângă buletin…' : 'Citește cipul'} onPress={read} disabled={can.length !== 6} loading={busy} />
        ) : (
          <Button title="Scanează buletinul cu camera" variant="secondary" onPress={() => router.replace({ pathname: '/profil-nou/scanare', params })} />
        )
      }
    >
      {/* desenul doar ilustrează textul de dedesubt: TalkBack citește textul */}
      <View style={styles.hero} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={styles.card}>
          <View style={styles.chip} />
          <Text style={styles.cardText} allowFontScaling={false}>
            CEI
          </Text>
        </View>
        <Text style={styles.waves} allowFontScaling={false}>
          )))
        </Text>
        <View style={styles.phone} />
      </View>
      <Text style={styles.heroText}>
        Pune buletinul pe masă și așază telefonul peste el, cu spatele pe buletin. Când simți o vibrație, ține-l nemișcat câteva secunde.
      </Text>
      {supported && <LinkButton title="Prima dată? Vezi pașii, pe rând" onPress={() => router.push({ pathname: '/profil-nou/ajutor-nfc', params })} />}

      {!supported && (
        <Notice
          tone="warn"
          text={
            nfcModule
              ? 'Telefonul acesta nu are NFC. Poți scana buletinul cu camera.'
              : 'Citirea cipului merge doar în aplicația instalată pe un telefon Android cu NFC.'
          }
        />
      )}

      <Field
        label="CAN (codul de acces de pe buletin)"
        value={can}
        onChangeText={(v) => setCan(v.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad"
        maxLength={6}
        placeholder="6 cifre"
        hint="Cele 6 cifre din colțul din dreapta-jos de pe fața buletinului. Deschid cipul doar pentru acest telefon."
        style={mono}
      />

      {error && <Notice tone="bad" text={error} />}
      {error && supported && <LinkButton title="Nu merge? Vezi ce poți încerca" onPress={() => router.push({ pathname: '/profil-nou/ajutor-nfc', params })} />}

      <Details title="Ce se întâmplă la citire">
        <Step n={1} title="Canal securizat cu cipul" text="Telefonul și cipul deschid o conexiune criptată (PACE), pe baza CAN-ului." />
        <Step n={2} title="Datele și semnătura statului" text="Se citesc doar datele din zona MRZ (DG1) și semnătura lor (SOD). Poza nu se citește." />
        <Step
          n={3}
          title="Cipul își dovedește originalitatea"
          text="Cipul folosește o cheie secretă pusă de stat, care nu se poate copia (Chip Authentication sau Active Authentication). Așa se vede că datele nu sunt copiate pe alt cip."
        />
        <Step
          n={4}
          title="Verificarea pe server"
          text="La fiecare înscriere, serverul verifică semnătura până la certificatul României (Passive Authentication) și, dacă există, semnătura cipului."
        />
      </Details>
    </Screen>
  )
}

/** Mesajele modulului nativ, pe înțeles. */
function friendlyNfcError(message: string): string {
  if (/tag was lost|TagLost|connection/i.test(message)) return 'Legătura cu cipul s-a întrerupt. Ține telefonul nemișcat pe buletin și încearcă din nou.'
  if (/PACE|access denied|security status|authentication/i.test(message)) return 'Cipul nu a acceptat codul. Verifică cele 6 cifre CAN de pe fața buletinului.'
  if (/timeout|timed out/i.test(message)) return 'Nu am găsit cipul. Mută ușor telefonul pe buletin până simți vibrația.'
  return message
}

const useStyles = makeStyles((colors) => ({
  hero: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16, paddingVertical: 18 },
  card: {
    width: 104,
    height: 66,
    borderRadius: 9,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accentLine,
    padding: 9,
    justifyContent: 'space-between',
  },
  chip: { width: 22, height: 16, borderRadius: 3, backgroundColor: '#d9b44a' },
  cardText: { fontSize: 11, fontWeight: '700', color: colors.accent2, alignSelf: 'flex-end' },
  waves: { fontSize: 22, color: colors.accent, fontWeight: '700' },
  phone: { width: 42, height: 78, borderRadius: 10, borderWidth: 3, borderColor: colors.ink2 },
  heroText: { fontSize: 15, lineHeight: 22, color: colors.ink2, textAlign: 'center' },
}))
