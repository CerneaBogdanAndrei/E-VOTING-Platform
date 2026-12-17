// Scanarea buletinului: camera fotografiază zona MRZ, iar OCR-ul rulează pe telefon (ML Kit). Fără modulul
// nativ, rândurile MRZ se pot scrie de mână. Cifrele de control ale MRZ-ului prind o citire greșită.

import { CameraView, useCameraPermissions } from 'expo-camera'
import { router, useLocalSearchParams } from 'expo-router'
import { useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Text } from '../../components/ui/Text'
import { parseMrz, type MrzData } from '../../api'
import { MrzSummary } from '../../components/identity/MrzSummary'
import { Button, Card, Field, LinkButton, Notice, P, Screen } from '../../components/ui'
import { errorMessage } from '../../lib/format'
import { ocrModule } from '../../lib/native'
import { setPendingIdentity } from '../../lib/pending-identity'
import { identityFromMrz } from '../../lib/profile'
import { mono } from '../../lib/theme'
import { useSecureScreen } from '../../lib/secure-screen'

export default function ScanProfileScreen() {
  // CNP-ul, cheile și chitanța nu apar în capturi de ecran sau în lista aplicațiilor recente
  useSecureScreen()
  const params = useLocalSearchParams<{ upgrade?: string; from?: string }>()
  const [permission, requestPermission] = useCameraPermissions()
  const camera = useRef<CameraView>(null)
  const [typing, setTyping] = useState(!ocrModule)
  const [mrzText, setMrzText] = useState('')
  const [mrz, setMrz] = useState<MrzData | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  const readMrz = (text: string) => {
    setMrzText(text)
    const parsed = parseMrz(text)
    setMrz(parsed)
    setError(parsed ? undefined : 'Nu am găsit zona MRZ. Încadrează doar rândurile cu „<<<” de jos, bine luminate, și încearcă din nou.')
  }

  const scan = async () => {
    if (!camera.current || !ocrModule) return
    setBusy(true)
    setError(undefined)
    try {
      const photo = await camera.current.takePictureAsync({ quality: 0.9, skipProcessing: false })
      readMrz(await ocrModule.recognizeText(photo.uri))
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const usable = !!mrz && mrz.valid && !!mrz.cnp && !mrz.expired
  const confirm = () => {
    if (!mrz || !usable) return
    setPendingIdentity(identityFromMrz(mrz, typing ? 'mrz' : 'camera'))
    router.push({ pathname: '/profil-nou/confirma', params })
  }

  const footer = usable ? (
    <Button title="Folosește aceste date" onPress={confirm} />
  ) : !typing && permission?.granted ? (
    <Button title="Scanează" onPress={scan} loading={busy} />
  ) : undefined

  return (
    <Screen footer={footer}>
      {!typing && ocrModule && (
        <>
          {!permission?.granted ? (
            <Card>
              <P>Ca să citim buletinul, aplicația are nevoie de cameră. Imaginea se procesează doar pe telefon și se șterge imediat.</P>
              <Button title="Permite accesul la cameră" onPress={requestPermission} />
            </Card>
          ) : (
            <View style={styles.cameraBox}>
              <CameraView ref={camera} style={styles.camera} facing="back" autofocus="on" />
              <View style={styles.frame} pointerEvents="none" />
              <Text style={styles.cameraText}>Încadrează rândurile cu „&lt;&lt;&lt;” de jos ale buletinului în chenar.</Text>
            </View>
          )}
          <LinkButton title="Scrie rândurile MRZ de mână" onPress={() => setTyping(true)} />
        </>
      )}

      {typing && (
        <>
          {!ocrModule && <Notice tone="accent" text="Scanarea cu camera merge în aplicația instalată. Aici poți scrie rândurile MRZ de pe buletin." />}
          <Field
            label="Rândurile MRZ (cele cu „<<<”)"
            value={mrzText}
            onChangeText={readMrz}
            autoCapitalize="characters"
            autoCorrect={false}
            multiline
            placeholder={'IDROUPOPESCU<<ANDREI<<<<...\nGL123456<4ROU0403125M3104289...'}
            style={[mono, { fontSize: 13, minHeight: 84 }]}
          />
          {ocrModule && <LinkButton title="Înapoi la cameră" onPress={() => setTyping(false)} />}
        </>
      )}

      {mrz && <MrzSummary mrz={mrz} />}
      {error && <Notice tone="bad" text={error} />}
    </Screen>
  )
}

const styles = StyleSheet.create({
  cameraBox: { borderRadius: 16, overflow: 'hidden', backgroundColor: '#0e1726' },
  camera: { width: '100%', aspectRatio: 1.4 },
  frame: { position: 'absolute', left: 16, right: 16, bottom: 44, height: 72, borderWidth: 2, borderColor: '#7ea0ff', borderStyle: 'dashed', borderRadius: 10 },
  cameraText: { color: '#c7d4f5', fontSize: 13, textAlign: 'center', padding: 10 },
})
