// Ultimul pas al profilului: blocarea aplicației cu deblocarea telefonului (amprentă, față sau PIN).

import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { Button, H1, Notice, P, Screen } from '../../components/ui'
import { authenticate, deviceSecurity, type DeviceSecurity } from '../../lib/lock'
import { useProfile } from '../../lib/profile'
import { makeStyles } from '../../lib/theme'

export default function SecurityScreen() {
  const styles = useStyles()
  const { setLockEnabled } = useProfile()
  const [security, setSecurity] = useState<DeviceSecurity>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  useEffect(() => {
    void deviceSecurity().then(setSecurity)
  }, [])

  const done = () => router.replace('/scrutine')

  const enable = async () => {
    setBusy(true)
    setError(undefined)
    if (await authenticate('Activează blocarea aplicației')) {
      await setLockEnabled(true)
      done()
    } else {
      setError('Nu s-a confirmat. Poți încerca din nou sau poți activa blocarea mai târziu, din Profil.')
      setBusy(false)
    }
  }

  return (
    <Screen
      footer={
        <>
          {security?.available && <Button title="Activează blocarea" onPress={enable} loading={busy} />}
          <Button title={security?.available ? 'Mai târziu' : 'Continuă'} variant="secondary" onPress={done} />
        </>
      }
    >
      <View style={styles.hero}>
        <View style={styles.lock}>
          <View style={styles.shackle} />
          <View style={styles.body} />
        </View>
      </View>
      <H1>Protejează aplicația</H1>
      <P>
        Dacă îți lași telefonul deblocat, nimeni nu poate deschide aplicația sau trimite un vot în numele tău: la deschidere și la trimiterea votului se cere{' '}
        {security?.label ?? 'deblocarea telefonului'}.
      </P>
      <P muted>Aplicația nu vede amprenta sau fața: Android doar îi confirmă că ești tu.</P>
      {security && !security.available && (
        <Notice
          tone="warn"
          text="Telefonul nu are setat un PIN, un model sau o amprentă. Setează unul din setările telefonului, apoi activează blocarea din Profil."
        />
      )}
      {error && <Notice tone="bad" text={error} />}
    </Screen>
  )
}

const useStyles = makeStyles((colors) => ({
  hero: { alignItems: 'center', paddingTop: 20, paddingBottom: 8 },
  lock: { alignItems: 'center' },
  shackle: { width: 34, height: 30, borderWidth: 6, borderBottomWidth: 0, borderColor: colors.accent, borderTopLeftRadius: 17, borderTopRightRadius: 17 },
  body: { width: 56, height: 44, borderRadius: 10, backgroundColor: colors.accent },
}))
