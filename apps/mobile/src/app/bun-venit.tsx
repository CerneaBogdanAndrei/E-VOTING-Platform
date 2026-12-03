// Prima pornire: ce face aplicația, în trei idei, apoi crearea profilului cu buletinul.

import { router } from 'expo-router'
import { StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button, Screen } from '../components/ui'
import { colors } from '../lib/theme'

const POINTS = [
  {
    mark: '1',
    title: 'Te identifici cu buletinul',
    text: 'O singură dată, cu cartea de identitate. Fără cont și fără parolă: datele stau criptat doar pe telefonul tău.',
  },
  {
    mark: '2',
    title: 'Votul tău rămâne secret',
    text: 'Se criptează pe telefon înainte să plece. Nici serverul, nici comisia nu pot vedea pe cine ai ales.',
  },
  {
    mark: '3',
    title: 'Verifici singur că a fost numărat',
    text: 'Primești un cod cu care îți găsești votul în registrul public. Rezultatul îl poate recalcula oricine.',
  },
]

export default function WelcomeScreen() {
  const insets = useSafeAreaInsets()
  return (
    <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: colors.bg }}>
      <Screen footer={<Button title="Începe" onPress={() => router.push('/profil-nou')} />}>
        <View style={styles.hero}>
          <View style={styles.logo}>
            <Text style={styles.logoMark}>✓</Text>
          </View>
          <Text style={styles.title}>Vot verificabil</Text>
          <Text style={styles.tagline}>Votezi de pe telefon, în siguranță, și poți dovedi oricând că votul tău a fost numărat corect.</Text>
        </View>
        {POINTS.map((p) => (
          <View key={p.title} style={styles.point}>
            <View style={styles.pointMark}>
              <Text style={styles.pointMarkText}>{p.mark}</Text>
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={styles.pointTitle}>{p.title}</Text>
              <Text style={styles.pointText}>{p.text}</Text>
            </View>
          </View>
        ))}
      </Screen>
    </View>
  )
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: 10, paddingTop: 28, paddingBottom: 12 },
  logo: { width: 84, height: 84, borderRadius: 26, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  logoMark: { color: '#fff', fontSize: 46, fontWeight: '800' },
  title: { fontSize: 28, fontWeight: '800', color: colors.ink },
  tagline: { fontSize: 16, lineHeight: 23, color: colors.ink2, textAlign: 'center', paddingHorizontal: 8 },
  point: { flexDirection: 'row', gap: 14, backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 16 },
  pointMark: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  pointMarkText: { fontSize: 16, fontWeight: '800', color: colors.accent2 },
  pointTitle: { fontSize: 16, fontWeight: '700', color: colors.ink },
  pointText: { fontSize: 14, lineHeight: 20, color: colors.ink2 },
})
