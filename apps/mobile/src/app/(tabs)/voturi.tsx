// Voturile alegătorului: chitanța fiecărui vot trimis de pe acest telefon (codul de urmărire), cu
// verificarea în registrul public la o atingere. Opțiunea aleasă nu se păstrează nicăieri.

import { router, useFocusEffect } from 'expo-router'
import { useCallback } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { api, type Election } from '../../api'
import { Card, H2, Loading, Notice, P, Screen, StatusTag } from '../../components/ui'
import { formatDateTime, shortHash } from '../../lib/format'
import { useAllSessions, type VoterSession } from '../../lib/session'
import { colors, mono } from '../../lib/theme'
import { useAsync } from '../../lib/useAsync'

export default function MyVotesScreen() {
  const sessions = useAllSessions()
  const { data, error, reload } = useAsync(() => api.listElections(), [])
  useFocusEffect(useCallback(() => reload(), [reload]))

  const withSession = (filter: (s: VoterSession) => boolean) =>
    (data ?? [])
      .filter((e) => sessions[e.id] && filter(sessions[e.id]))
      .sort((a, b) => Date.parse(sessions[b.id].receipt?.receivedAt ?? b.closesAt) - Date.parse(sessions[a.id].receipt?.receivedAt ?? a.closesAt))
  const voted = withSession((s) => !!s.receipt)
  const enrolled = withSession((s) => !s.receipt && !!s.registration)

  if (!data && !error) return <Loading />

  return (
    <Screen>
      {error && <Notice tone="bad" text={error.message} />}
      {voted.length === 0 && (
        <View style={styles.empty}>
          <View style={styles.emptyMark}>
            <Text style={styles.emptyMarkText}>✓</Text>
          </View>
          <H2>Încă n-ai votat</H2>
          <P muted>După fiecare vot, aici găsești chitanța lui: codul cu care verifici oricând că votul tău e în registrul public și a fost numărat.</P>
        </View>
      )}

      {voted.map((e) => (
        <VoteReceipt key={e.id} election={e} session={sessions[e.id]} />
      ))}

      {enrolled.length > 0 && (
        <View style={{ gap: 10 }}>
          <Text style={styles.group}>Înscris, fără vot încă</Text>
          {enrolled.map((e) => (
            <Card key={e.id} onPress={() => router.push({ pathname: '/scrutin/[id]', params: { id: e.id } })}>
              <StatusTag status={e.status} />
              <Text style={styles.title}>{e.title}</Text>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  )
}

function VoteReceipt({ election: e, session }: { election: Election; session: VoterSession }) {
  const r = session.receipt!
  return (
    <Card onPress={() => router.push({ pathname: '/scrutin/[id]/verifica', params: { id: e.id } })}>
      <View style={styles.row}>
        <StatusTag status={e.status} />
        <Text style={styles.when}>{formatDateTime(r.receivedAt)}</Text>
      </View>
      <Text style={styles.title}>{e.title}</Text>
      <View style={styles.codeRow}>
        <Text style={styles.codeLabel}>Cod de urmărire</Text>
        <Text style={styles.code}>{shortHash(r.trackingCode, 10, 6)}</Text>
      </View>
      <Text style={styles.link}>
        {e.status === 'tallied' ? 'Votul tău a intrat la numărare · Verifică  ›' : `Buletinul #${r.seq} în registrul public · Verifică  ›`}
      </Text>
    </Card>
  )
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', gap: 10, paddingVertical: 40, paddingHorizontal: 12 },
  emptyMark: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  emptyMarkText: { fontSize: 30, fontWeight: '800', color: colors.accent2 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  when: { fontSize: 13, color: colors.muted },
  title: { fontSize: 17, fontWeight: '600', color: colors.ink, lineHeight: 23 },
  codeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: colors.surface2, borderRadius: 10, padding: 10 },
  codeLabel: { fontSize: 13, color: colors.muted },
  code: { ...mono, fontSize: 14, color: colors.ink },
  link: { fontSize: 14, fontWeight: '600', color: colors.accent2 },
  group: { fontSize: 13, fontWeight: '700', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 6, paddingHorizontal: 4 },
})
