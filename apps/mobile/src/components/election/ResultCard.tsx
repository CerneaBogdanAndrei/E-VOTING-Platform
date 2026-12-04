import { View } from 'react-native'
import { Text } from '../ui/Text'
import { api, contestGroups, thresholdLabel, type Election } from '../../api'
import { candidateLabel, percent } from '../../lib/format'
import { makeStyles, useTheme } from '../../lib/theme'
import { useAsync } from '../../lib/useAsync'
import { Card, H2, Loading, Meter, Notice, P } from '../ui'

/** Rezultatul publicat, cu bare proporționale; candidatul cu cele mai multe voturi e evidențiat, votul alb apare la final. */
export function ResultCard({ election }: { election: Election }) {
  const styles = useStyles()
  const result = useAsync(() => api.getResult(election.id), [election.id])
  if (result.error) return <Notice tone="bad" text={result.error.message} />
  if (!result.data) return <Loading />
  const r = result.data
  const groups = contestGroups(election)

  return (
    <Card>
      <H2>Rezultat</H2>
      <P muted>
        Din {r.totalBallots} buletine{election.allowRevote ? ' numărate (ultimul vot al fiecăruia)' : ''}, decriptat împreună de{' '}
        {election.threshold === null ? 'toți trustees' : `trustees (${thresholdLabel(election.threshold, election.trustees.length)})`}.
      </P>
      {groups.map((g) => (
        <View key={g.contest.id}>
          {groups.length > 1 && <Text style={styles.contest}>{g.contest.title}</Text>}
          <ContestBars rows={g.candidates.map((c) => ({ c, votes: r.counts.find((x) => x.candidateId === c.id)?.votes ?? 0 }))} total={r.totalBallots} />
        </View>
      ))}
    </Card>
  )
}

/** Barele unui scrutin de pe buletin (se umplu pe rând); cel mai votat evidențiat, votul alb la final. */
function ContestBars({ rows, total }: { rows: { c: Election['candidates'][number]; votes: number }[]; total: number }) {
  const styles = useStyles()
  const { colors } = useTheme()
  const candidates = rows.filter((x) => x.c.kind === 'candidate').sort((a, b) => b.votes - a.votes)
  const blank = rows.find((x) => x.c.kind === 'blank')
  const max = Math.max(1, ...candidates.map((x) => x.votes))
  const r = { totalBallots: total }
  return (
    <>
      {candidates.map(({ c, votes }, i) => (
        <View key={c.id} style={{ gap: 6, paddingVertical: 6 }}>
          <View style={styles.head}>
            <Text style={styles.name}>{c.name}</Text>
            <Text style={styles.name}>
              {votes} <Text style={styles.meta}>({percent(votes, r.totalBallots)})</Text>
            </Text>
          </View>
          <Meter value={votes / max} color={i === 0 && votes > 0 ? colors.accent : colors.accentLine} delay={i * 90} />
        </View>
      ))}
      {blank && (
        <View style={[styles.head, styles.blank]}>
          <Text style={styles.meta}>{candidateLabel(blank.c)}</Text>
          <Text style={styles.meta}>
            {blank.votes} ({percent(blank.votes, r.totalBallots)})
          </Text>
        </View>
      )}
    </>
  )
}

const useStyles = makeStyles((colors) => ({
  head: { flexDirection: 'row', justifyContent: 'space-between' },
  name: { fontSize: 15, fontWeight: '600', color: colors.ink },
  meta: { fontSize: 13, color: colors.muted, lineHeight: 18 },
  blank: { paddingTop: 8, marginTop: 4, borderTopWidth: 1, borderTopColor: colors.line },
  contest: { fontSize: 14, fontWeight: '700', color: colors.accent2, marginTop: 10 },
}))
