import { router } from 'expo-router'
import { StyleSheet, Text, View } from 'react-native'
import type { Election } from '../../api'
import { timingText } from '../../lib/election-view'
import { useNow } from '../../lib/useNow'
import type { VoterSession } from '../../lib/session'
import { colors } from '../../lib/theme'
import { Card, PulseDot, StatusTag, Tag } from '../ui'

const open = (id: string) => router.push({ pathname: '/scrutin/[id]', params: { id } })

/** Scrutinul la care alegătorul poate vota acum: evidențiat, cu îndemnul la vot. */
export function VoteNowCard({ election: e }: { election: Election }) {
  const now = useNow()
  return (
    <Card onPress={() => open(e.id)} style={styles.now}>
      <View style={styles.nowHead}>
        <PulseDot color="#9ff0c9" />
        <Text style={styles.nowLabel}>POȚI VOTA ACUM</Text>
      </View>
      <Text style={styles.nowTitle}>{e.title}</Text>
      <Text style={styles.nowMeta}>{timingText(e, now)}</Text>
      <View style={styles.nowAction}>
        <Text style={styles.nowActionText}>Votează →</Text>
      </View>
    </Card>
  )
}

/** Un scrutin din listă: starea lui, timpul și ce a făcut alegătorul la el. */
export function ElectionCard({ election: e, session }: { election: Election; session?: VoterSession }) {
  const now = useNow()
  return (
    <Card onPress={() => open(e.id)}>
      <View style={styles.row}>
        <StatusTag status={e.status} />
        {session?.receipt ? <Tag label="✓ Ai votat" tone="ok" /> : session?.registration ? <Tag label="Înscris" tone="accent" /> : null}
      </View>
      <Text style={styles.title}>{e.title}</Text>
      <Text style={styles.meta}>{timingText(e, now)}</Text>
    </Card>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  title: { fontSize: 17, fontWeight: '600', color: colors.ink, lineHeight: 23 },
  meta: { fontSize: 13, color: colors.muted },
  now: { backgroundColor: colors.accent, borderColor: colors.accent, padding: 18, gap: 6 },
  nowHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nowLabel: { fontSize: 12, fontWeight: '800', letterSpacing: 1, color: '#cfdcff' },
  nowTitle: { fontSize: 20, fontWeight: '700', color: '#fff', lineHeight: 26 },
  nowMeta: { fontSize: 14, color: '#dbe5ff' },
  nowAction: { alignSelf: 'flex-start', marginTop: 8, backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8 },
  nowActionText: { fontSize: 15, fontWeight: '700', color: colors.accent2 },
})
