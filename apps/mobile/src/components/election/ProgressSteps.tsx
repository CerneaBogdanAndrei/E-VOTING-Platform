import { View } from 'react-native'
import { CheckMark, Text } from '../ui'
import { SMALL_TEXT_SCALE } from '../ui/Text'
import type { VoterSession } from '../../lib/session'
import { makeStyles, useTheme } from '../../lib/theme'

/** Cei trei pași ai alegătorului, pe un rând: înscriere, vot, verificare. */
export function ProgressSteps({ session }: { session: VoterSession }) {
  const styles = useStyles()
  const { colors } = useTheme()
  const steps = [
    { label: 'Înscriere', done: !!session.registration },
    { label: 'Vot', done: !!session.receipt },
    { label: 'Verificare', done: !!session.verifiedAt },
  ]
  const current = steps.findIndex((s) => !s.done)
  return (
    <View
      style={styles.row}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={
        current === -1
          ? 'Toți pașii sunt făcuți: înscriere, vot, verificare'
          : `Pasul ${current + 1} din 3: ${steps[current].label}${
              current > 0
                ? `. Făcut: ${steps
                    .slice(0, current)
                    .map((s) => s.label.toLowerCase())
                    .join(', ')}`
                : ''
            }`
      }
      accessibilityValue={{ min: 0, max: 3, now: current === -1 ? 3 : current }}
    >
      {steps.map((s, i) => (
        <View key={s.label} style={styles.step}>
          <View style={styles.track}>
            <View style={[styles.line, i === 0 && styles.hidden, (s.done || i === current) && styles.lineOn]} />
            <View style={[styles.dot, s.done && styles.dotDone, i === current && styles.dotCurrent]}>
              {s.done ? (
                <CheckMark size={12} color={colors.surface} />
              ) : (
                <Text style={[styles.dotText, i === current && { color: colors.accent2 }]} maxFontSizeMultiplier={SMALL_TEXT_SCALE}>
                  {i + 1}
                </Text>
              )}
            </View>
            <View style={[styles.line, i === steps.length - 1 && styles.hidden, s.done && styles.lineOn]} />
          </View>
          <Text style={[styles.label, (s.done || i === current) && { color: colors.ink }]}>{s.label}</Text>
        </View>
      ))}
    </View>
  )
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.line, paddingVertical: 12 },
  step: { flex: 1, alignItems: 'center', gap: 6 },
  track: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  line: { flex: 1, height: 2, backgroundColor: colors.line },
  lineOn: { backgroundColor: colors.ok },
  hidden: { opacity: 0 },
  dot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.line2,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotDone: { backgroundColor: colors.ok, borderColor: colors.ok },
  dotCurrent: { borderColor: colors.accent },
  dotText: { fontSize: 13, fontWeight: '700', color: colors.muted },
  label: { fontSize: 13, fontWeight: '600', color: colors.muted },
}))
