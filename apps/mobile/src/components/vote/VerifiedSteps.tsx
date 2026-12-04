import { StyleSheet, Text, View } from 'react-native'
import { colors } from '../../lib/theme'
import { FadeIn } from '../ui'

/**
 * Ce a verificat telefonul, pas cu pas (bifele apar pe rând): exact verificările din `verifyOwnBallot`, adică
 * intrarea găsită după cod, buletinul recalculat și comparat cu cel trimis, hash-ul intrării (legat de toate
 * voturile dinainte) egal cu codul de urmărire.
 */
export function VerifiedSteps({ seq }: { seq: number }) {
  const steps = [
    `Găsit în registrul public, la poziția #${seq}`,
    'Conținutul e exact buletinul trimis de pe telefon',
    'Codul de urmărire se potrivește cu hash-ul recalculat pe telefon',
  ]
  return (
    <View style={styles.list}>
      {steps.map((text, i) => (
        <FadeIn key={text} delay={150 + i * 260} style={styles.step}>
          <View style={styles.dot}>
            <Text style={styles.dotText}>✓</Text>
          </View>
          <Text style={styles.text}>{text}</Text>
        </FadeIn>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  list: { gap: 8 },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  dot: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.ok, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  dotText: { color: '#fff', fontSize: 13, fontWeight: '800' },
  text: { flex: 1, fontSize: 15, lineHeight: 21, color: colors.ink },
})
