// Voturile alegătorului: chitanța fiecărui vot trimis de pe acest telefon (codul de urmărire), cu
// verificarea în registrul public la o atingere. Opțiunea aleasă nu se păstrează nicăieri.

import { router, useFocusEffect } from 'expo-router'
import { useCallback } from 'react'
import { View } from 'react-native'
import { api, type Election } from '../../api'
import { Card, CheckMark, H2, Loading, Notice, P, Screen, StatusTag, Text } from '../../components/ui'
import { Fingerprint } from '../../components/vote/Fingerprint'
import { Ticket } from '../../components/vote/Ticket'
import { formatDateTime, shortHash } from '../../lib/format'
import { useAllSessions, type VoterSession } from '../../lib/session'
import { makeStyles, mono, useTheme } from '../../lib/theme'
import { useAsync } from '../../lib/useAsync'
import { useSecureScreen } from '../../lib/secure-screen'

export default function MyVotesScreen() {
  // CNP-ul, cheile și chitanța nu apar în capturi de ecran sau în lista aplicațiilor recente
  useSecureScreen()
  const styles = useStyles()
  const { colors } = useTheme()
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
            <CheckMark size={26} color={colors.accent2} weight={4} />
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
  const styles = useStyles()
  const r = session.receipt!
  return (
    <Ticket
      onPress={() => router.push({ pathname: '/scrutin/[id]/verifica', params: { id: e.id } })}
      label={`Chitanța votului la ${e.title}. Atinge ca să verifici votul.`}
      top={
        <>
          <View style={styles.row}>
            <StatusTag status={e.status} />
            <Text style={styles.when}>{formatDateTime(r.receivedAt)}</Text>
          </View>
          <Text style={styles.title}>{e.title}</Text>
        </>
      }
      bottom={
        <>
          <View style={styles.row}>
            <Text style={styles.codeLabel}>Cod de urmărire</Text>
            <View style={styles.codeRow}>
              <Fingerprint hash={r.trackingCode} />
              <Text style={styles.code}>{shortHash(r.trackingCode, 10, 6)}</Text>
            </View>
          </View>
          <Text style={styles.link}>
            {e.status !== 'tallied'
              ? `Buletinul #${r.seq} din registrul public. Verifică-l`
              : session.finalCheck?.counted
                ? 'Votul tău a fost numărat. Vezi detaliile'
                : session.finalCheck && session.finalCheck.status !== 'not-tallied'
                  ? 'Verificarea finală a găsit o problemă. Vezi detaliile'
                  : 'Se verifică numărarea votului tău. Vezi detaliile'}
          </Text>
        </>
      }
    />
  )
}

const useStyles = makeStyles((colors) => ({
  empty: { alignItems: 'flex-start', gap: 10, paddingVertical: 24, paddingHorizontal: 4 },
  emptyMark: { width: 56, height: 56, borderRadius: 16, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  when: { fontSize: 14, color: colors.muted },
  title: { fontSize: 18, fontWeight: '700', color: colors.ink, lineHeight: 24 },
  codeLabel: { fontSize: 14, color: colors.muted, fontWeight: '600' },
  code: { ...mono, fontSize: 15, color: colors.ink },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  link: { fontSize: 15, fontWeight: '600', color: colors.accent2 },
  group: { fontSize: 17, fontWeight: '700', color: colors.ink, marginTop: 6, paddingHorizontal: 2 },
}))
