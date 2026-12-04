import { StyleSheet, Text, View } from 'react-native'
import { quorumState, type Election } from '../../api'
import { percent, plural } from '../../lib/format'
import { colors } from '../../lib/theme'
import { Card, Meter } from '../ui'

/** Participarea: câți au votat din cei de pe listă, ca bară, cu linia cvorumului (dacă scrutinul are unul). */
export function Turnout({ election: e }: { election: Election }) {
  const { voters, eligible } = e.stats
  if (e.status === 'draft') return <Text style={styles.draft}>Pe lista alegătorilor: {plural(eligible, 'persoană', 'persoane')}</Text>
  const quorum = quorumState(e)
  const marker = quorum.required > 0 && eligible > 0 ? quorum.required / eligible : undefined
  const quorumText =
    quorum.required === 0
      ? ''
      : quorum.reached
        ? ' · cvorum atins'
        : e.status === 'open'
          ? ` · pentru cvorum mai trebuie ${quorum.missing}`
          : ` · cvorum neatins (trebuiau ${quorum.required})`
  return (
    <Card>
      <View style={styles.head}>
        <Text style={styles.label}>Participare</Text>
        <Text style={styles.value}>{percent(voters, eligible)}</Text>
      </View>
      <Meter value={eligible > 0 ? voters / eligible : 0} color={colors.ok} marker={marker} />
      <Text style={styles.meta}>
        {voters} din {plural(eligible, 'alegător', 'alegători')} {voters === 1 ? 'a' : 'au'} votat{quorumText}
      </Text>
    </Card>
  )
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  label: { fontSize: 15, fontWeight: '600', color: colors.ink },
  value: { fontSize: 20, fontWeight: '800', color: colors.ok },
  meta: { fontSize: 13, color: colors.muted, lineHeight: 18 },
  draft: { fontSize: 13, color: colors.muted, textAlign: 'center' },
})
