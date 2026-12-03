// Profilul: buletinul din aplicație, securitatea (blocarea), serverul, explicațiile și ștergerea datelor.

import Constants from 'expo-constants'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { Alert, StyleSheet, Text } from 'react-native'
import { server } from '../../api'
import { IdentityCard } from '../../components/identity/IdentityCard'
import { Button, Row, Screen, Section, SwitchRow } from '../../components/ui'
import { authenticate, deviceSecurity, type DeviceSecurity } from '../../lib/lock'
import { useProfile } from '../../lib/profile'
import { useClearSessions } from '../../lib/session'
import { colors } from '../../lib/theme'

export default function ProfileScreen() {
  const { identity, lockEnabled, setLockEnabled, removeIdentity } = useProfile()
  const clearSessions = useClearSessions()
  const [security, setSecurity] = useState<DeviceSecurity>()

  useEffect(() => {
    void deviceSecurity().then(setSecurity)
  }, [])

  if (!identity) return null

  const toggleLock = async (on: boolean) => {
    // și oprirea cere confirmarea: altfel oricine cu telefonul în mână ar putea scoate protecția
    if (await authenticate(on ? 'Activează blocarea aplicației' : 'Oprește blocarea aplicației')) await setLockEnabled(on)
  }

  const remove = () =>
    Alert.alert(
      'Ștergi profilul?',
      'Buletinul, cheile de vot și chitanțele se șterg de pe acest telefon. Voturile deja trimise rămân în registrul public și se numără.',
      [
        { text: 'Anulează', style: 'cancel' },
        {
          text: 'Șterge',
          style: 'destructive',
          onPress: async () => {
            await clearSessions()
            await removeIdentity()
            router.replace('/bun-venit')
          },
        },
      ],
    )

  return (
    <Screen>
      <IdentityCard identity={identity} />
      {!identity.chip && (
        <Button
          title="Verifică-ți buletinul cu cipul (NFC)"
          variant="secondary"
          onPress={() => router.push({ pathname: '/profil-nou/nfc', params: { upgrade: '1' } })}
        />
      )}

      <Section
        title="Securitate"
        footer={security?.available === false ? 'Telefonul nu are setat un PIN sau o amprentă; setează-le din setările telefonului.' : undefined}
      >
        <SwitchRow
          title="Blocare la deschidere"
          subtitle={`Cu ${security?.label ?? 'deblocarea telefonului'}, la deschidere și la trimiterea votului.`}
          value={lockEnabled}
          onChange={toggleLock}
          disabled={!security?.available}
          last
        />
      </Section>

      <Section title="Server">
        <Row
          title={server.kind === 'local' ? 'Integrat în aplicație' : 'Server extern'}
          subtitle={server.kind === 'local' ? 'Mod demonstrativ: totul rulează pe acest telefon' : server.url}
          onPress={() => router.push('/setari/server')}
          last
        />
      </Section>

      <Section title="Despre">
        <Row title="Cum funcționează și de ce e sigur" onPress={() => router.push('/despre')} />
        <Row title="Măsurători pe acest telefon" subtitle="Cât durează criptarea și verificarea unui vot" onPress={() => router.push('/masuratori')} last />
      </Section>

      <Section>
        <Row title="Șterge profilul de pe telefon" tone="bad" onPress={remove} last />
      </Section>

      <Text style={styles.version}>Vot verificabil {Constants.expoConfig?.version ?? ''} · ElGamal pe ristretto255</Text>
    </Screen>
  )
}

const styles = StyleSheet.create({
  version: { fontSize: 12, color: colors.muted, textAlign: 'center', marginTop: 4 },
})
