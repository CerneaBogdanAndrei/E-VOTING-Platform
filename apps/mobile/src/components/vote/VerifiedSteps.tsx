import { View } from 'react-native'
import { Text } from '../ui/Text'
import { makeStyles, useTheme } from '../../lib/theme'
import { CheckBadge, FadeIn } from '../ui'

/**
 * Ce a verificat telefonul, pas cu pas (bifele apar pe rând): exact verificările din `verifyOwnBallot`, adică
 * intrarea găsită după cod, buletinul recalculat și comparat cu cel trimis, hash-ul intrării (legat de toate
 * voturile dinainte) egal cu codul de urmărire.
 */
export function VerifiedSteps({ seq }: { seq: number }) {
  const styles = useStyles()
  const { colors } = useTheme()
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
            <CheckBadge color={colors.ok} on={colors.surface} />
          </View>
          <Text style={styles.text}>{text}</Text>
        </FadeIn>
      ))}
    </View>
  )
}

const useStyles = makeStyles((colors) => ({
  list: { gap: 8 },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  dot: { marginTop: 1 },
  text: { flex: 1, fontSize: 16, lineHeight: 22, color: colors.ink },
}))
