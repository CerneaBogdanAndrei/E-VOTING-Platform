// Pagina unui scrutin: ce se votează, unde e alegătorul (înscriere, vot, verificare) și acțiunea următoare,
// fixată jos. „Votează” face singur înscrierea cu buletinul din profil, dacă nu e deja făcută.

import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { useCallback, useRef, useState } from 'react'
import { Alert, View } from 'react-native'
import { Text } from '../../../components/ui/Text'
import { api, demoTools, plural, type Election } from '../../../api'
import { CandidateList } from '../../../components/election/CandidateList'
import { FinalCheckCard } from '../../../components/election/FinalCheckCard'
import { actionPlan, type VoterAction } from '../../../components/election/PrimaryAction'
import { ProgressSteps } from '../../../components/election/ProgressSteps'
import { Reminders } from '../../../components/election/Reminders'
import { ResultCard } from '../../../components/election/ResultCard'
import { Turnout } from '../../../components/election/Turnout'
import { Button, Card, H1, LinkButton, Loading, Notice, Screen, StatusTag, Tag } from '../../../components/ui'
import { timingText } from '../../../lib/election-view'
import { friendlyError } from '../../../lib/errors'
import { useFinalChecks } from '../../../lib/final-checks'
import { activeAuthBlocked, needsLiveChip, registerWithProfile, useProfile } from '../../../lib/profile'
import { useSession } from '../../../lib/session'
import { makeStyles } from '../../../lib/theme'
import { useAsync } from '../../../lib/useAsync'

export default function ElectionScreen() {
  const styles = useStyles()
  const { id } = useLocalSearchParams<{ id: string }>()
  const election = useAsync(() => api.getElection(id), [id])
  const { session, update } = useSession(id)
  const { identity } = useProfile()
  const finalChecks = useFinalChecks()
  const [busy, setBusy] = useState<VoterAction>()
  const [error, setError] = useState<string>()

  // reîncarcă la revenirea pe ecran (după vot sau citirea cipului), nu și la prima afișare
  const { reload } = election
  const firstFocus = useRef(true)
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) firstFocus.current = false
      else reload()
    }, [reload]),
  )

  if (election.error)
    return (
      <Screen footer={<Button title="Încearcă din nou" onPress={reload} />}>
        <Notice tone="bad" text={friendlyError(election.error)} />
      </Screen>
    )
  if (!election.data || !identity) return <Loading />
  const e = election.data
  const needsChip = e.requireNfc && !identity.chip
  const plan = actionPlan(e, session, needsChip, activeAuthBlocked(e, identity))

  /** Înscrierea cu buletinul din profil (o cheie nouă, doar pentru acest scrutin). */
  const register = async () => {
    const result = await registerWithProfile(api, e, identity)
    update(result)
  }

  const act = async (action: VoterAction) => {
    setError(undefined)
    if (action === 'verify') return router.push({ pathname: '/scrutin/[id]/verifica', params: { id } })
    if (action === 'chip') return router.push({ pathname: '/profil-nou/nfc', params: { upgrade: '1', from: id } })
    if (action === 'revote') return router.push({ pathname: '/scrutin/[id]/vot', params: { id } })
    // „doar NFC”: cipul semnează provocarea serverului chiar la înscriere, pe ecranul lui
    if ((action === 'vote' || action === 'register') && (!session.registration || !session.credential) && needsLiveChip(e, identity)) {
      return router.push({ pathname: '/scrutin/[id]/cip', params: { id, ...(action === 'vote' ? { next: 'vote' } : {}) } })
    }
    setBusy(action)
    try {
      if (!session.registration || !session.credential) await register()
      if (action === 'vote') router.push({ pathname: '/scrutin/[id]/vot', params: { id } })
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setBusy(undefined)
    }
  }

  return (
    <Screen
      footer={
        plan.buttons.length > 0 ? (
          <>
            {plan.buttons.map((b) => (
              <Button
                key={b.action}
                title={busy === b.action ? 'Îți confirmăm identitatea…' : b.title}
                variant={b.variant}
                onPress={() => act(b.action)}
                loading={busy === b.action}
                disabled={!!busy}
              />
            ))}
          </>
        ) : undefined
      }
    >
      <View style={{ gap: 8 }}>
        <StatusTag status={e.status} />
        <H1>{e.title}</H1>
        <Text style={styles.timing}>{timingText(e)}</Text>
        <Facts election={e} />
      </View>

      {(e.status === 'open' || e.status === 'draft' || session.receipt) && <ProgressSteps session={session} />}
      {plan.notice && <Notice tone={plan.notice.tone} text={plan.notice.text} />}
      {error && <Notice tone="bad" text={error} />}

      <Reminders election={e} voted={!!session.receipt} />

      {e.status === 'tallied' && session.receipt && (
        <FinalCheckCard
          check={session.finalCheck}
          running={finalChecks.running}
          onDetails={() => router.push({ pathname: '/scrutin/[id]/verifica', params: { id } })}
        />
      )}

      {e.status === 'tallied' ? <ResultCard election={e} /> : <CandidateList election={e} />}

      <Turnout election={e} />

      {demoTools && (e.status === 'open' || e.status === 'closed') && <DemoFinish election={e} onDone={reload} />}
    </Screen>
  )
}

/** Ce trebuie știut dintr-o privire: câte opțiuni, votul alb, revotul, cartea electronică. */
function Facts({ election: e }: { election: Election }) {
  const styles = useStyles()
  const candidates = e.candidates.filter((c) => c.kind === 'candidate').length
  const facts = [
    e.contests.length > 1 ? `${e.contests.length} scrutine pe buletin` : plural(candidates, 'candidat', 'candidați'),
    ...(e.candidates.some((c) => c.kind === 'blank') ? ['Vot alb permis'] : []),
    ...(e.allowRevote ? ['Poți vota din nou'] : []),
    ...(e.requireNfc ? ['Doar cu cartea electronică'] : []),
    ...(e.requireNfc && e.activeAuthentication === 'required' ? ['Cipul confirmă înscrierea'] : []),
  ]
  return (
    <View style={styles.facts}>
      {facts.map((f) => (
        <Tag key={f} label={f} />
      ))}
    </View>
  )
}

/** Doar pe serverul integrat: încheierea votului la cerere, ca rezultatul (cu votul tău) să se vadă imediat. */
function DemoFinish({ election: e, onDone }: { election: Election; onDone: () => void }) {
  const styles = useStyles()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<string>()
  const finish = () =>
    Alert.alert('Încheie votul acum?', 'Mod demonstrativ: votul se închide înainte de termen, iar trustees decriptează împreună totalul.', [
      { text: 'Anulează', style: 'cancel' },
      {
        text: 'Încheie și numără',
        onPress: async () => {
          setBusy(true)
          setFailed(undefined)
          try {
            await demoTools!.closeAndTally(e.id)
          } catch (err) {
            // fără asta, o eroare (de exemplu scrutinul închis între timp) nu se vedea deloc
            setFailed(friendlyError(err))
          } finally {
            setBusy(false)
            onDone()
          }
        },
      },
    ])
  return (
    <Card style={styles.demo}>
      <Text style={styles.demoLabel}>Mod demonstrativ</Text>
      <Text style={styles.demoText}>
        Pe serverul integrat poți vedea tot drumul unui vot fără să aștepți data de închidere: votul se închide, iar rezultatul se calculează din voturile
        criptate.
      </Text>
      {failed && <Notice tone="bad" text={failed} />}
      <LinkButton title={busy ? 'Se numără…' : 'Încheie votul acum și publică rezultatul'} onPress={finish} />
    </Card>
  )
}

const useStyles = makeStyles((colors) => ({
  timing: { fontSize: 16, color: colors.accent2, fontWeight: '600' },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  demo: { backgroundColor: colors.surface2, borderStyle: 'dashed', borderColor: colors.line2 },
  demoLabel: { fontSize: 15, fontWeight: '700', color: colors.ink },
  demoText: { fontSize: 15, color: colors.ink2, lineHeight: 22 },
}))
