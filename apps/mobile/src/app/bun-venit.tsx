// Prima pornire: ce face aplicația, în trei pași (chiar sunt pașii alegătorului, în ordine), apoi crearea
// profilului cu buletinul.

import { router } from 'expo-router'
import { Image, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button, Screen, Text } from '../components/ui'
import { makeStyles } from '../lib/theme'

const STEPS = [
  {
    title: 'Te identifici cu buletinul',
    text: 'O singură dată, cu cartea de identitate. Fără cont și fără parolă: datele stau criptat doar pe telefonul tău.',
  },
  {
    title: 'Votul tău rămâne secret',
    text: 'Se criptează pe telefon înainte să plece. Nici serverul, nici comisia nu pot vedea pe cine ai ales.',
  },
  {
    title: 'Verifici singur că a fost numărat',
    text: 'Primești o chitanță cu care îți găsești votul în registrul public. Rezultatul îl poate recalcula oricine.',
  },
]

export default function WelcomeScreen() {
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <Screen footer={<Button title="Începe" onPress={() => router.push('/profil-nou')} />}>
        <View style={styles.hero}>
          <Image source={require('../../assets/logo.png')} style={styles.logo} accessibilityIgnoresInvertColors />
          <Text style={styles.title} accessibilityRole="header">
            Vot verificabil
          </Text>
          <Text style={styles.tagline}>Votezi de pe telefon și poți dovedi oricând că votul tău a fost numărat corect.</Text>
        </View>
        <View style={styles.list}>
          {STEPS.map((p, i) => (
            <View key={p.title} style={[styles.step, i > 0 && styles.stepLine]}>
              <Text style={styles.num}>{i + 1}</Text>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={styles.stepTitle}>{p.title}</Text>
                <Text style={styles.stepText}>{p.text}</Text>
              </View>
            </View>
          ))}
        </View>
      </Screen>
    </View>
  )
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.bg },
  hero: { gap: 10, paddingTop: 20, paddingBottom: 6 },
  logo: { width: 64, height: 64, marginBottom: 10 },
  title: { fontSize: 38, lineHeight: 42, fontWeight: '800', letterSpacing: -1, color: colors.ink },
  tagline: { fontSize: 18, lineHeight: 26, color: colors.ink2 },
  list: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 18 },
  step: { flexDirection: 'row', gap: 16, paddingVertical: 18 },
  stepLine: { borderTopWidth: 1, borderTopColor: colors.line },
  num: { fontSize: 28, lineHeight: 30, fontWeight: '800', color: colors.accent2, width: 22 },
  stepTitle: { fontSize: 17, fontWeight: '700', color: colors.ink },
  stepText: { fontSize: 15, lineHeight: 22, color: colors.ink2 },
}))
