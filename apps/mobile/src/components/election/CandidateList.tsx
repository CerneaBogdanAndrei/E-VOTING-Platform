import { View } from 'react-native'
import { Text } from '../ui/Text'
import { contestGroups, type Election } from '../../api'
import { makeStyles } from '../../lib/theme'
import { Card, H2, P } from '../ui'

/** Candidații, grupați pe scrutine când pe buletin sunt mai multe. */
export function CandidateList({ election }: { election: Election }) {
  const styles = useStyles()
  const groups = contestGroups(election)
  const blank = election.candidates.some((c) => c.kind === 'blank')
  return (
    <Card>
      <H2>Candidați</H2>
      {groups.length > 1 && <P muted>Pe buletin sunt {groups.length} scrutine: votezi câte un candidat în fiecare, cu o singură înregistrare.</P>}
      {groups.map((g) => (
        <View key={g.contest.id}>
          {groups.length > 1 && <Text style={styles.contest}>{g.contest.title}</Text>}
          {g.candidates
            .filter((c) => c.kind === 'candidate')
            .map((c) => (
              <View key={c.id} style={styles.candidate}>
                <Text style={styles.name}>{c.name}</Text>
                <Text style={styles.meta}>{c.description}</Text>
              </View>
            ))}
        </View>
      ))}
      {blank && <P muted>Se poate vota și „vot alb” (niciun candidat), numărat separat.</P>}
      {election.allowRevote && <P muted>Poți vota din nou până la închidere: contează ultimul tău vot.</P>}
    </Card>
  )
}

const useStyles = makeStyles((colors) => ({
  candidate: { paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.line },
  contest: { fontSize: 14, fontWeight: '700', color: colors.accent2, marginTop: 8, marginBottom: 2 },
  name: { fontSize: 15, fontWeight: '600', color: colors.ink },
  meta: { fontSize: 13, color: colors.muted, lineHeight: 18 },
}))
