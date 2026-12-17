// Ecranul principal: salutul, scrutinele la care se poate vota acum (evidențiate), apoi restul, pe grupe.

import { useFocusEffect } from 'expo-router'
import { useCallback, useRef } from 'react'
import { RefreshControl, View } from 'react-native'
import { Text } from '../../components/ui/Text'
import { api, server, type Election } from '../../api'
import { ElectionList, VoteNowCard } from '../../components/election/ElectionCard'
import { Button, Loading, Notice, Screen } from '../../components/ui'
import { groupElections } from '../../lib/election-view'
import { useFinalChecks } from '../../lib/final-checks'
import { plural } from '../../lib/format'
import { firstName, useProfile } from '../../lib/profile'
import { useAllSessions } from '../../lib/session'
import { makeStyles, useTheme } from '../../lib/theme'
import { useAsync } from '../../lib/useAsync'

export default function ElectionsScreen() {
  const styles = useStyles()
  const { colors } = useTheme()
  const { identity } = useProfile()
  const { data, error, loading, reload } = useAsync(() => api.listElections(), [])
  const finalChecks = useFinalChecks()
  // la tragerea listei în jos: scrutinele din nou și verificarea finală a voturilor de la scrutinele numărate
  const refresh = () => {
    reload()
    void finalChecks.run()
  }
  const sessions = useAllSessions()

  // la întoarcerea pe ecran (după vot), lista se reîncarcă
  const firstFocus = useRef(true)
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) firstFocus.current = false
      else reload()
    }, [reload]),
  )

  const groups = groupElections(data ?? [], sessions)
  const name = identity ? firstName(identity) : ''

  return (
    <Screen refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={refresh} tintColor={colors.accent} />}>
      <View style={{ gap: 4 }}>
        <Text style={styles.hello}>{name ? `Bună, ${name}` : 'Bună'}</Text>
        {data && (
          <Text style={styles.summary}>
            {groups.toVote.length > 0
              ? `Poți vota acum la ${plural(groups.toVote.length, 'scrutin', 'scrutine')}.`
              : 'Nu ai niciun vot de dat acum. Te anunțăm când se deschide următorul.'}
          </Text>
        )}
      </View>

      {loading && !data && <Loading />}
      {error && (
        <>
          <Notice tone="bad" text={server.kind === 'remote' ? `Serverul nu răspunde (${server.url}). Verifică conexiunea la internet.` : error.message} />
          <Button title="Încearcă din nou" variant="secondary" onPress={reload} />
        </>
      )}

      {groups.toVote.map((e) => (
        <VoteNowCard key={e.id} election={e} />
      ))}

      <Group title="Ai votat" items={groups.voted} sessions={sessions} />
      <Group title="Urmează" items={groups.upcoming} sessions={sessions} />
      <Group title="Încheiate" items={groups.finished} sessions={sessions} />

      {data && data.length === 0 && <Notice text="Nu există încă niciun scrutin pe acest server." />}
    </Screen>
  )
}

function Group({ title, items, sessions }: { title: string; items: Election[]; sessions: ReturnType<typeof useAllSessions> }) {
  const styles = useStyles()
  if (items.length === 0) return null
  return (
    <View style={{ gap: 10 }}>
      <Text style={styles.group} accessibilityRole="header">
        {title}
      </Text>
      <ElectionList items={items} sessions={sessions} />
    </View>
  )
}

const useStyles = makeStyles((colors) => ({
  hello: { fontSize: 34, lineHeight: 39, fontWeight: '800', letterSpacing: -0.8, color: colors.ink },
  summary: { fontSize: 16, color: colors.ink2, lineHeight: 23 },
  group: { fontSize: 17, fontWeight: '700', color: colors.ink, marginTop: 4, paddingHorizontal: 2 },
}))
