import { router } from 'expo-router'
import { Pressable, View } from 'react-native'
import type { Election } from '../../api'
import { timingText } from '../../lib/election-view'
import type { VoterSession } from '../../lib/session'
import { makeStyles, radius, useTheme } from '../../lib/theme'
import { useNow } from '../../lib/useNow'
import { Card, Chevron, PulseDot, StatusTag, Tag, Text } from '../ui'

const open = (id: string) => router.push({ pathname: '/scrutin/[id]', params: { id } })

/** Scrutinul la care alegătorul poate vota acum: panoul în tuș, cu timpul rămas și butonul. */
export function VoteNowCard({ election: e }: { election: Election }) {
  const styles = useStyles()
  const now = useNow()
  return (
    <Card onPress={() => open(e.id)} style={styles.now}>
      <View style={styles.nowHead}>
        <PulseDot color="#8ff0c4" />
        <Text style={styles.nowLabel}>Vot deschis</Text>
      </View>
      <Text style={styles.nowTitle}>{e.title}</Text>
      <Text style={styles.nowMeta}>{timingText(e, now)}</Text>
      <View style={styles.nowAction}>
        <Text style={styles.nowActionText}>Votează</Text>
      </View>
    </Card>
  )
}

/** O grupă de scrutine pe o singură foaie, cu o linie între ele. */
export function ElectionList({ items, sessions }: { items: Election[]; sessions: Record<string, VoterSession> }) {
  const styles = useStyles()
  return (
    <View style={styles.list}>
      {items.map((e, i) => (
        <ElectionCard key={e.id} election={e} session={sessions[e.id]} first={i === 0} />
      ))}
    </View>
  )
}

/** Un scrutin din listă: starea lui, timpul și ce a făcut alegătorul la el. */
export function ElectionCard({ election: e, session, first = true }: { election: Election; session?: VoterSession; first?: boolean }) {
  const styles = useStyles()
  const { colors } = useTheme()
  const now = useNow()
  return (
    <Pressable
      onPress={() => open(e.id)}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, !first && styles.rowLine, pressed && styles.rowPressed]}
    >
      <View style={{ flex: 1, gap: 6 }}>
        <View style={styles.rowHead}>
          <StatusTag status={e.status} />
          {session?.receipt ? <Tag label="Ai votat" tone="ok" /> : session?.registration ? <Tag label="Înscris" tone="accent" /> : null}
        </View>
        <Text style={styles.title}>{e.title}</Text>
        <Text style={styles.meta}>{timingText(e, now)}</Text>
      </View>
      <Chevron direction="right" color={colors.line2} />
    </Pressable>
  )
}

const useStyles = makeStyles((colors) => ({
  list: { backgroundColor: colors.surface, borderRadius: radius, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 16, paddingLeft: 18, paddingRight: 12 },
  rowLine: { borderTopWidth: 1, borderTopColor: colors.line },
  rowPressed: { backgroundColor: colors.surface2 },
  rowHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontSize: 17, lineHeight: 22, fontWeight: '700', color: colors.ink },
  meta: { fontSize: 14, lineHeight: 19, color: colors.muted },
  now: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
    borderRadius: 20,
    padding: 20,
    gap: 8,
    shadowColor: colors.shadow,
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  nowHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nowLabel: { fontSize: 14, fontWeight: '700', color: colors.onAccent, opacity: 0.85 },
  nowTitle: { fontSize: 23, lineHeight: 28, fontWeight: '800', letterSpacing: -0.3, color: colors.onAccent },
  nowMeta: { fontSize: 15, lineHeight: 21, color: colors.onAccent, opacity: 0.85 },
  nowAction: { alignSelf: 'flex-start', marginTop: 8, backgroundColor: colors.onAccent, borderRadius: 12, paddingHorizontal: 22, paddingVertical: 11 },
  nowActionText: { fontSize: 16, fontWeight: '800', color: colors.accent },
}))
