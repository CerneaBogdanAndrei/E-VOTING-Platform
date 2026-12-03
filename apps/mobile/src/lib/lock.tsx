// Blocarea aplicației cu deblocarea telefonului: amprentă, față sau PIN, prin dialogul sistemului
// (expo-local-authentication). Aplicația nu vede niciodată amprenta sau fața: primește doar „da” sau „nu”
// de la Android. Fața apare în dialog doar dacă telefonul o oferă aplicațiilor (pe unele modele, recunoașterea
// facială deblochează doar ecranul, iar aplicațiile primesc amprenta și PIN-ul).

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AppState, Platform, StyleSheet, Text, View } from 'react-native'
import * as LocalAuthentication from 'expo-local-authentication'
import { Button } from '../components/ui'
import { colors } from './theme'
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

/** Dialogul sistemului (amprentă, față sau PIN). `true` dacă alegătorul s-a identificat. */
export async function authenticate(promptMessage: string): Promise<boolean> {
  if (Platform.OS === 'web') return true
  authenticating = true
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      promptSubtitle: 'Vot verificabil',
      cancelLabel: 'Anulează',
      // „weak” lasă și fața (clasa 2 pe Android), acolo unde telefonul o oferă aplicațiilor
      biometricsSecurityLevel: 'weak',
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
          <View style={styles.badge}>
            <Text style={styles.badgeText}>✓</Text>
          </View>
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

const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: 14 },
  badge: { width: 72, height: 72, borderRadius: 22, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#fff', fontSize: 38, fontWeight: '800' },
  title: { fontSize: 22, fontWeight: '700', color: colors.ink },
  text: { fontSize: 15, color: colors.muted, marginBottom: 12 },
})
