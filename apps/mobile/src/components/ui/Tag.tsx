import { StyleSheet, View } from 'react-native'
import { Text } from './Text'
import type { ElectionStatus } from '../../api'
import { statusLabel } from '../../lib/format'
import { useTheme } from '../../lib/theme'
import { toneColors, type Tone } from './tones'

/** O etichetă scurtă (ce trebuie știut despre un scrutin, „Ai votat”). */
export function Tag({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  const { colors } = useTheme()
  const c = toneColors(colors, tone)
  return (
    <View style={[styles.tag, { backgroundColor: c.bg }]}>
      <Text style={[styles.tagText, { color: c.fg }]}>{label}</Text>
    </View>
  )
}

const statusTone: Record<ElectionStatus, Tone> = { draft: 'neutral', open: 'ok', closed: 'warn', tallied: 'accent', cancelled: 'bad' }

/** Starea scrutinului: un punct colorat și cuvântul, fără chenar (starea se citește, nu se apasă). */
export function StatusTag({ status }: { status: ElectionStatus }) {
  const { colors } = useTheme()
  const c = toneColors(colors, statusTone[status])
  const dot = statusTone[status] === 'neutral' ? colors.muted : c.fg
  return (
    <View style={styles.status}>
      <View style={[styles.dot, { backgroundColor: dot }]} />
      <Text style={[styles.statusText, { color: dot }]}>{statusLabel[status]}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  tag: { alignSelf: 'flex-start', borderRadius: 8, paddingHorizontal: 9, paddingVertical: 4 },
  tagText: { fontSize: 13, fontWeight: '600' },
  status: { flexDirection: 'row', alignItems: 'center', gap: 7, alignSelf: 'flex-start' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { fontSize: 14, fontWeight: '600' },
})
