// „Actualizează aplicația”: la pornire și la revenirea în prim-plan, aplicația întreabă serverul instituției (`/health`)
// ce versiune minimă cere și ce protocol folosește. Dacă aplicația e prea veche (sau protocolul e mai nou decât cel pe
// care îl cunoaște), arată doar ecranul de actualizare, cu legătura spre ultimul APK stabil. Serverul integrat face parte
// din aplicație, deci e mereu compatibil; un server care nu răspunde nu blochează aplicația (erorile apar pe ecrane).

import Constants from 'expo-constants'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { AppState, Image, Linking, View } from 'react-native'
import { api, appCompatibility, LATEST_APK_URL, server, type AppCompatibility } from '../api'
import { Button } from '../components/ui'
import { Text } from '../components/ui/Text'
import { makeStyles } from './theme'

export const APP_VERSION: string = Constants.expoConfig?.version ?? '0.0.0'

export function UpdateGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppCompatibility>({ ok: true })

  // întrebarea serverului: rezultatul ajunge în stare doar după răspuns (o eroare de rețea nu blochează)
  const check = useCallback(() => {
    if (server.kind === 'local') return
    api.health().then(
      (health) => setState(appCompatibility(APP_VERSION, health)),
      () => undefined,
    )
  }, [])

  useEffect(() => {
    if (server.kind === 'local') return
    let active = true
    const ask = () =>
      api.health().then(
        (health) => active && setState(appCompatibility(APP_VERSION, health)),
        () => undefined,
      )
    void ask()
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void ask())
    return () => {
      active = false
      sub.remove()
    }
  }, [])

  if (state.ok) return <>{children}</>
  return <UpdateRequired text={state.text} onRetry={check} />
}

/** Ecranul de actualizare: de ce, legătura spre APK și „Verifică din nou” (după instalare). */
export function UpdateRequired({ text, onRetry }: { text: string; onRetry: () => void }) {
  const styles = useStyles()
  return (
    <View style={styles.screen} accessibilityViewIsModal>
      <Image source={require('../../assets/logo.png')} style={styles.logo} accessibilityIgnoresInvertColors />
      <Text style={styles.title} accessibilityRole="header">
        Actualizează aplicația
      </Text>
      <Text style={styles.text}>{text}</Text>
      <Text style={styles.text}>Instalează versiunea nouă peste cea de acum: profilul, cheile și chitanțele de pe telefon rămân.</Text>
      <View style={styles.buttons}>
        <Button title="Descarcă versiunea nouă" onPress={() => void Linking.openURL(LATEST_APK_URL)} />
        <Button title="Verifică din nou" variant="secondary" onPress={onRetry} />
      </View>
      <Text style={styles.version}>Versiunea de pe telefon: {APP_VERSION}</Text>
    </View>
  )
}

const useStyles = makeStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 28 },
  logo: { width: 80, height: 80 },
  title: { fontSize: 26, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  text: { fontSize: 16, lineHeight: 23, color: colors.ink2, textAlign: 'center' },
  buttons: { alignSelf: 'stretch', gap: 10, marginTop: 8 },
  version: { fontSize: 13, color: colors.muted },
}))
