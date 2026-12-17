// „Votul tău a fost numărat”: rezultatul verificării finale, făcute singură de aplicație după numărare (final-checks.tsx),
// cu acces rapid la detalii (ecranul de verificare).

import { ActivityIndicator, View } from 'react-native'
import type { FinalCheck } from '../../api'
import { Card, CheckMark, LinkButton, Notice } from '../ui'
import { Text } from '../ui/Text'
import { makeStyles, useTheme } from '../../lib/theme'

export function FinalCheckCard({ check, running, onDetails }: { check: FinalCheck | undefined; running: boolean; onDetails: () => void }) {
  const styles = useStyles()
  const { colors } = useTheme()
  if (check?.counted) {
    return (
      <Card style={styles.ok}>
        <View style={styles.head}>
          <View style={styles.mark}>
            <CheckMark size={18} color={colors.ok} weight={3} />
          </View>
          <Text style={styles.title} accessibilityRole="header">
            Votul tău a fost numărat
          </Text>
        </View>
        <Text style={styles.text}>{check.detail}</Text>
        <LinkButton title="Vezi detaliile" onPress={onDetails} />
      </Card>
    )
  }
  if (!check || check.status === 'not-tallied') {
    return (
      <Card>
        <View style={styles.head}>
          {running && <ActivityIndicator color={colors.accent} />}
          <Text style={styles.text}>
            {running ? 'Se verifică dacă votul tău a fost numărat…' : 'Verificarea numărării se face singură, când telefonul are conexiune.'}
          </Text>
        </View>
      </Card>
    )
  }
  return (
    <View style={{ gap: 8 }}>
      <Notice tone={check.status === 'replaced' ? 'accent' : 'bad'} text={check.detail} />
      <LinkButton title="Vezi detaliile" onPress={onDetails} />
    </View>
  )
}

const useStyles = makeStyles((colors) => ({
  ok: { backgroundColor: colors.okSoft, borderColor: colors.ok },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  mark: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: colors.ok, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 19, fontWeight: '800', color: colors.ink, flexShrink: 1 },
  text: { fontSize: 15, lineHeight: 22, color: colors.ink2, flexShrink: 1 },
}))
