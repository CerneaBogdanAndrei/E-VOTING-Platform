// Profilul: buletinul din aplicație, securitatea (blocarea), serverul, explicațiile și ștergerea datelor.

import { reloadAppAsync } from 'expo'
import Constants from 'expo-constants'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { Alert, View } from 'react-native'
import { Text } from '../../components/ui/Text'
import { server } from '../../api'
import { ChipStatus } from '../../components/identity/ChipStatus'
import { IdentityCard } from '../../components/identity/IdentityCard'
import { Button, Row, Screen, Section, Segmented, SwitchRow } from '../../components/ui'
import { authenticate, deviceSecurity, type DeviceSecurity } from '../../lib/lock'
import { useProfile } from '../../lib/profile'
import { useClearSessions, useVaultSessions } from '../../lib/session'
import { makeStyles, useTheme } from '../../lib/theme'
import { wipeAllData } from '../../lib/wipe'
import { useSecureScreen } from '../../lib/secure-screen'

export default function ProfileScreen() {
  // CNP-ul, cheile și chitanța nu apar în capturi de ecran sau în lista aplicațiilor recente
  useSecureScreen()
  const styles = useStyles()
  const { pref, setPref } = useTheme()
  const { identity, lockEnabled, setLockEnabled, removeIdentity } = useProfile()
  const clearSessions = useClearSessions()
  const { sealAll, unsealAll } = useVaultSessions()
  const [security, setSecurity] = useState<DeviceSecurity>()

  useEffect(() => {
    void deviceSecurity().then(setSecurity)
  }, [])

  if (!identity) return null

  const toggleLock = async (on: boolean) => {
    // și oprirea cere confirmarea: altfel oricine cu telefonul în mână ar putea scoate protecția
    if (!(await authenticate(on ? 'Activează blocarea aplicației' : 'Oprește blocarea aplicației'))) return
    try {
      if (on) {
        // seiful se creează întâi, apoi cheile de vot existente se sigilează în el
        await setLockEnabled(true)
        await sealAll()
      } else {
        // cheile se deschid înainte ca seiful să dispară
        const { dropped } = await unsealAll(() => authenticate('Deschide cheile de vot', 'strong'))
        await setLockEnabled(false)
        if (dropped)
          Alert.alert(
            'Chei de vot pierdute',
            `${dropped === 1 ? 'O cheie de vot nu mai putea' : `${dropped} chei de vot nu mai puteau`} fi deschise (Android le-a invalidat). Dacă n-ai votat încă, înscrie-te din nou la acel scrutin.`,
          )
      }
    } catch (err) {
      Alert.alert('Blocarea nu s-a schimbat', err instanceof Error ? err.message : String(err))
    }
  }

  const remove = () =>
    Alert.alert(
      'Ștergi profilul?',
      'Se șterg de pe acest telefon: buletinul (cu CNP-ul), cheile de vot și chitanțele de pe toate serverele folosite, datele serverului integrat, amintirile și setările aplicației. Voturile deja trimise rămân în registrul public și se numără.',
      [
        { text: 'Anulează', style: 'cancel' },
        {
          text: 'Șterge tot',
          style: 'destructive',
          onPress: async () => {
            await wipeAllData()
            // repornirea golește și ce era în memorie (sesiunile, serverul integrat), apoi începe de la „Bun venit”
            await reloadAppAsync('Profilul a fost șters').catch(async () => {
              await clearSessions()
              await removeIdentity()
              router.replace('/bun-venit')
            })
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
      {identity.chip && (
        <ChipStatus evidence={identity.chip.evidence} onReadAgain={() => router.push({ pathname: '/profil-nou/nfc', params: { upgrade: '1' } })} />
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

      <Section title="Aspect" footer="Pe „Automat”, aplicația se schimbă singură odată cu tema telefonului.">
        <View style={styles.segment}>
          <Segmented
            label="Aspectul aplicației"
            value={pref}
            onChange={setPref}
            options={[
              { value: 'system', label: 'Automat' },
              { value: 'light', label: 'Luminos' },
              { value: 'dark', label: 'Întunecat' },
            ]}
          />
        </View>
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
        <Row title="Confidențialitate" subtitle="Ce date se folosesc, unde stau și cum le ștergi" onPress={() => router.push('/confidentialitate')} />
        <Row title="Licențe" subtitle="Aplicația (MIT) și componentele pe care le conține" onPress={() => router.push('/licente')} last />
      </Section>

      <Section title="Pentru specialiști">
        <Row title="Măsurători pe acest telefon" subtitle="Cât durează criptarea și verificarea unui vot" onPress={() => router.push('/masuratori')} last />
      </Section>

      <Section>
        <Row title="Șterge profilul de pe telefon" tone="bad" onPress={remove} last />
      </Section>

      <Text style={styles.version}>Vot verificabil {Constants.expoConfig?.version ?? ''}, criptare ElGamal pe ristretto255</Text>
    </Screen>
  )
}

const useStyles = makeStyles((colors) => ({
  segment: { padding: 10 },
  version: { fontSize: 13, color: colors.muted, textAlign: 'center', marginTop: 4 },
}))
