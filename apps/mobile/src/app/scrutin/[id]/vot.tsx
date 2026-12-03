// Votul: alegerea (câte o opțiune în fiecare scrutin de pe buletin), apoi verificarea alegerii, cu criptarea
// făcută singură pe telefon, și trimiterea, confirmată cu amprenta, fața sau PIN-ul (dacă blocarea e
// pornită). Opțional, auditul Benaloh. Cu revotul permis, un vot nou îl înlocuiește pe cel anterior.

import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { ballotHash, type EncryptedBallot } from '@evoting/crypto'
import { api, contestGroups, prepareBallot, recoverReceipt, submitBallot, type BallotReceipt } from '../../../api'
import { Button, H1, Loading, Notice, P, Screen } from '../../../components/ui'
import { BallotReview } from '../../../components/vote/BallotReview'
import { BenalohAudit } from '../../../components/vote/BenalohAudit'
import { CandidateOption } from '../../../components/vote/CandidateOption'
import { friendlyError } from '../../../lib/errors'
import { useConfirmWithDevice } from '../../../lib/lock'
import { cancelReminders } from '../../../lib/notifications'
import { useSession } from '../../../lib/session'
import { colors } from '../../../lib/theme'
import { useAsync } from '../../../lib/useAsync'

type Stage = 'choose' | 'review' | 'audit'

export default function VoteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const election = useAsync(() => api.getElection(id), [id])
  const { session, update } = useSession(id)
  const confirmWithDevice = useConfirmWithDevice()
  // poziția aleasă în fiecare scrutin de pe buletin (cheia: poziția scrutinului)
  const [choices, setChoices] = useState<Record<number, number>>({})
  const [stage, setStage] = useState<Stage>('choose')
  const [prepared, setPrepared] = useState<{ ballot: EncryptedBallot; ms: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  const e = election.data
  const groups = e ? contestGroups(e) : []
  const picks = groups.map((g) => choices[g.contest.position])
  const complete = groups.length > 0 && picks.every((p) => p !== undefined)

  // la verificarea alegerii, votul se criptează singur (după ce ecranul apucă să arate „se criptează”)
  const credentialForBallot = session.credential
  useEffect(() => {
    if (stage !== 'review' || prepared || !e || !credentialForBallot) return
    const contests = contestGroups(e)
    const positions = contests.map((g) => choices[g.contest.position])
    if (positions.some((p) => p === undefined)) return
    const timer = setTimeout(() => {
      try {
        const start = Date.now()
        const ballot = prepareBallot(e, credentialForBallot, contests.length === 1 ? positions[0] : positions)
        setPrepared({ ballot, ms: Date.now() - start })
      } catch (err) {
        setError(friendlyError(err))
      }
    }, 60)
    return () => clearTimeout(timer)
  }, [stage, prepared, e, credentialForBallot, choices])

  if (election.error)
    return (
      <Screen>
        <Notice tone="bad" text={friendlyError(election.error)} />
      </Screen>
    )
  if (!e) return <Loading />
  const { credential } = session

  if (!session.registration || !credential) {
    return (
      <Screen footer={<Button title="Înapoi la scrutin" onPress={() => router.back()} />}>
        <Notice tone="warn" text="Înscrierea la acest scrutin nu e pe acest telefon. Apasă „Votează” pe pagina scrutinului: înscrierea se face singură." />
      </Screen>
    )
  }

  const selected = complete ? picks.map((p) => e.candidates.find((c) => c.position === p)!) : []
  const revoting = !!session.receipt && e.allowRevote

  const submit = async () => {
    if (!prepared) return
    setError(undefined)
    if (!(await confirmWithDevice('Confirmă trimiterea votului'))) return
    setBusy(true)
    const done = (receipt: BallotReceipt) => {
      update({ receipt, verifiedAt: undefined })
      // a votat: amintirile acestui scrutin nu mai au rost
      void cancelReminders(e.id).catch(() => undefined)
      router.replace({ pathname: '/scrutin/[id]/confirmare', params: { id } })
    }
    try {
      done(await submitBallot(api, e, credential, prepared.ballot))
    } catch (err) {
      // Răspunsul s-a pierdut după ce serverul a primit votul (rețeaua a căzut pe drum), iar o nouă
      // încercare primește „a votat deja”: votul e pe board, deci chitanța se ia de acolo, după credential.
      // Telefonul verifică local lanțul și semnătura intrării găsite înainte s-o păstreze, și că e chiar
      // buletinul de acum (cu revotul, ultimul vot de pe board poate fi cel anterior, nu acesta).
      const recovered = await recoverReceipt(api, e.id, credential.publicKey).catch(() => null)
      if (recovered && recovered.ballotHash === ballotHash(prepared.ballot.ballot)) return done(recovered)
      setError(friendlyError(err))
      setBusy(false)
    }
  }

  if (stage === 'audit' && prepared) {
    return (
      <BenalohAudit
        election={e}
        audited={prepared.ballot}
        onDone={() => {
          // buletinul auditat și-a dezvăluit numerele aleatoare, deci se aruncă; votul se recriptează
          setPrepared(null)
          setStage('review')
        }}
      />
    )
  }

  if (stage === 'review' && complete) {
    return (
      <BallotReview
        election={e}
        selected={selected}
        prepared={prepared}
        busy={busy}
        error={error}
        revote={e.allowRevote}
        onSubmit={submit}
        onAudit={() => setStage('audit')}
        onBack={() => {
          setPrepared(null)
          setStage('choose')
        }}
      />
    )
  }

  return (
    <Screen footer={<Button title="Continuă" onPress={() => setStage('review')} disabled={!complete || e.status !== 'open'} />}>
      <View style={{ gap: 4 }}>
        <H1>{e.title}</H1>
        <P muted>{groups.length > 1 ? `Pe buletin sunt ${groups.length} scrutine: alege câte o opțiune în fiecare.` : 'Alege o singură opțiune.'}</P>
      </View>
      {e.status !== 'open' && <Notice tone="warn" text="Votul nu este deschis acum." />}
      {revoting && (
        <Notice
          tone="accent"
          text="Ai votat deja. Dacă trimiți un vot nou, la numărare intră doar ultimul. Votul anterior rămâne în registru, marcat ca înlocuit."
        />
      )}
      {groups.map((g, i) => (
        <View key={g.contest.id} style={{ gap: 10 }}>
          {groups.length > 1 && (
            <Text style={styles.contest}>
              {i + 1}. {g.contest.title}
              {choices[g.contest.position] !== undefined ? '  ✓' : ''}
            </Text>
          )}
          {g.candidates.map((c) => (
            <CandidateOption
              key={c.id}
              candidate={c}
              selected={choices[g.contest.position] === c.position}
              onSelect={() => setChoices((all) => ({ ...all, [g.contest.position]: c.position }))}
            />
          ))}
        </View>
      ))}
      {error && <Notice tone="bad" text={error} />}
    </Screen>
  )
}

const styles = StyleSheet.create({
  contest: { fontSize: 17, fontWeight: '700', color: colors.accent2, marginTop: 6 },
})
