// Ecranul principal: salutul, scrutinele la care se poate vota acum (evidențiate), apoi restul, pe grupe.

import { useFocusEffect } from 'expo-router'
import { useCallback, useRef } from 'react'
import { RefreshControl, StyleSheet, Text, View } from 'react-native'
import { api, server } from '../../api'
import { ElectionCard, VoteNowCard } from '../../components/election/ElectionCard'
import { Button, FadeIn, Loading, Notice, Screen } from '../../components/ui'
import { groupElections } from '../../lib/election-view'
import { plural } from '../../lib/format'
import { firstName, useProfile } from '../../lib/profile'
import { useAllSessions } from '../../lib/session'
import { colors } from '../../lib/theme'
import { useAsync } from '../../lib/useAsync'

export default function ElectionsScreen() {
  const { identity } = useProfile()
  const { data, error, loading, reload } = useAsync(() => api.listElections(), [])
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
    <Screen refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={reload} tintColor={colors.accent} />}>
      <View style={{ gap: 4 }}>
        <Text style={styles.hello}>{name ? `Bună, ${name}!` : 'Bună!'}</Text>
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

      {groups.toVote.map((e, i) => (
        <FadeIn key={e.id} delay={i * 100}>
          <VoteNowCard election={e} />
        </FadeIn>
      ))}

      <Group title="Ai votat" items={groups.voted} sessions={sessions} />
      <Group title="Urmează" items={groups.upcoming} sessions={sessions} />
      <Group title="Încheiate" items={groups.finished} sessions={sessions} />

      {data && data.length === 0 && <Notice text="Nu există încă niciun scrutin pe acest server." />}
    </Screen>
  )
}

function Group({
  title,
  items,
  sessions,
}: {
  title: string
  items: Parameters<typeof ElectionCard>[0]['election'][]
  sessions: ReturnType<typeof useAllSessions>
}) {
  if (items.length === 0) return null
  return (
    <View style={{ gap: 10 }}>
      <Text style={styles.group}>{title}</Text>
      {items.map((e) => (
        <ElectionCard key={e.id} election={e} session={sessions[e.id]} />
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  hello: { fontSize: 26, fontWeight: '800', color: colors.ink },
  summary: { fontSize: 15, color: colors.ink2, lineHeight: 21 },
  group: { fontSize: 13, fontWeight: '700', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 6, paddingHorizontal: 4 },
})
