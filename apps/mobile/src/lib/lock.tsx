// Blocarea aplicației cu deblocarea telefonului: amprentă, față sau PIN, prin dialogul sistemului
// (expo-local-authentication). Aplicația nu vede niciodată amprenta sau fața: primește doar „da” sau „nu”
// de la Android. Fața apare în dialog doar dacă telefonul o oferă aplicațiilor (pe unele modele, recunoașterea
// facială deblochează doar ecranul, iar aplicațiile primesc amprenta și PIN-ul).

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AppState, Image, Platform, View } from 'react-native'
import { Text } from '../components/ui/Text'
import * as LocalAuthentication from 'expo-local-authentication'
import { Button } from '../components/ui'
import { makeStyles } from './theme'
import { firstName, useProfile } from './profile'

/** După cât timp în fundal se cere din nou deblocarea. */
const RELOCK_AFTER_MS = 60_000

export interface DeviceSecurity {
  /** Telefonul are cel puțin un PIN, un model sau o metodă biometrică. */
  available: boolean
  /** „amprentă, față sau PIN”: ce poate folosi alegătorul. */
  label: string
}

export async function deviceSecurity(): Promise<DeviceSecurity> {
  if (Platform.OS === 'web') return { available: false, label: 'deblocarea telefonului' }
  try {
    const [level, types] = await Promise.all([LocalAuthentication.getEnrolledLevelAsync(), LocalAuthentication.supportedAuthenticationTypesAsync()])
    const enrolled = await LocalAuthentication.isEnrolledAsync()
    const parts: string[] = []
    if (enrolled && types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) parts.push('amprentă')
    if (enrolled && types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) parts.push('față')
    if (enrolled && types.includes(LocalAuthentication.AuthenticationType.IRIS)) parts.push('iris')
    parts.push('PIN-ul telefonului')
    const label = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} sau ${parts.at(-1)}` : parts[0]
    return { available: level !== LocalAuthentication.SecurityLevel.NONE, label }
  } catch {
    return { available: false, label: 'deblocarea telefonului' }
  }
}

let authenticating = false

/**
 * Dialogul sistemului (amprentă, față sau PIN). `true` dacă alegătorul s-a identificat. `strong`: doar biometria
 * puternică sau PIN-ul, singurele care deschid cheile din Android Keystore (seiful cheilor de vot).
 */
export async function authenticate(promptMessage: string, level: 'weak' | 'strong' = 'weak'): Promise<boolean> {
  if (Platform.OS === 'web') return true
  authenticating = true
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      promptSubtitle: 'Vot verificabil',
      cancelLabel: 'Anulează',
      // „weak” lasă și fața (clasa 2 pe Android), acolo unde telefonul o oferă aplicațiilor
      biometricsSecurityLevel: level,
      disableDeviceFallback: false,
    })
    return result.success
  } catch {
    return false
  } finally {
    // dialogul sistemului poate trimite aplicația în fundal o clipă: nu se numără ca ieșire
    setTimeout(() => (authenticating = false), 1000)
  }
}

/** Confirmarea unei acțiuni importante (trimiterea votului), doar dacă blocarea e pornită. */
export function useConfirmWithDevice() {
  const { lockEnabled } = useProfile()
  return async (message: string) => (lockEnabled ? authenticate(message) : true)
}

/** Ecranul de blocare: acoperă aplicația la pornire și după un minut în fundal. */
export function LockGate({ children }: { children: ReactNode }) {
  const styles = useStyles()
  const { lockEnabled, identity } = useProfile()
  const [locked, setLocked] = useState(lockEnabled)
  const backgroundSince = useRef<number | null>(null)

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (authenticating) return
      if (state === 'background') backgroundSince.current = Date.now()
      if (state === 'active' && backgroundSince.current !== null) {
        if (lockEnabled && Date.now() - backgroundSince.current > RELOCK_AFTER_MS) setLocked(true)
        backgroundSince.current = null
      }
    })
    return () => sub.remove()
  }, [lockEnabled])

  const unlock = async () => {
    if (await authenticate('Deblochează aplicația')) setLocked(false)
  }

  // la afișarea ecranului de blocare, dialogul se deschide singur
  useEffect(() => {
    if (!locked) return
    void authenticate('Deblochează aplicația').then((ok) => ok && setLocked(false))
  }, [locked])

  return (
    <View style={{ flex: 1 }}>
      {children}
      {locked && lockEnabled && (
        <View style={styles.overlay} accessibilityViewIsModal>
          <Image source={require('../../assets/logo.png')} style={styles.logo} accessibilityIgnoresInvertColors />
          <Text style={styles.title}>Vot verificabil</Text>
          <Text style={styles.text}>{identity ? `Bună, ${firstName(identity)}! Deblochează ca să continui.` : 'Aplicația e blocată.'}</Text>
          <View style={{ alignSelf: 'stretch', paddingHorizontal: 32 }}>
            <Button title="Deblochează" onPress={unlock} />
          </View>
        </View>
      )}
    </View>
  )
}

const useStyles = makeStyles((colors) => ({
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: 14 },
  logo: { width: 80, height: 80 },
  title: { fontSize: 26, fontWeight: '800', letterSpacing: -0.4, color: colors.ink },
  text: { fontSize: 16, lineHeight: 23, color: colors.muted, marginBottom: 12, textAlign: 'center', paddingHorizontal: 32 },
}))
