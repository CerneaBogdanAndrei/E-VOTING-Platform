// Votul: alegerea candidatului (câte unul în fiecare scrutin de pe buletin), criptarea pe telefon,
// (opțional) auditul Benaloh, trimiterea. Cu revotul permis, un vot nou îl înlocuiește pe cel anterior.

import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { ballotHash, type EncryptedBallot } from '@evoting/crypto'
import { api, contestGroups, prepareBallot, recoverReceipt, submitBallot, type BallotReceipt } from '../../../api'
import { Button, H1, H2, Loading, Notice, P, Screen } from '../../../components/ui'
import { BallotReview } from '../../../components/vote/BallotReview'
import { BenalohAudit } from '../../../components/vote/BenalohAudit'
import { CandidateOption } from '../../../components/vote/CandidateOption'
import { errorMessage } from '../../../lib/format'
import { cancelReminders } from '../../../lib/notifications'
import { useSession } from '../../../lib/session'
import { useAsync } from '../../../lib/useAsync'

/** Rezultatul unui calcul și cât a durat, în milisecunde (criptarea buletinului, afișată alegătorului). */
function timed<T>(fn: () => T): { value: T; ms: number } {
  const start = Date.now()
  const value = fn()
  return { value, ms: Date.now() - start }
}

export default function VoteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const election = useAsync(() => api.getElection(id), [id])
  const { session, update } = useSession(id)
  // poziția aleasă în fiecare scrutin de pe buletin (cheia: poziția scrutinului)
  const [choices, setChoices] = useState<Record<number, number>>({})
  const [prepared, setPrepared] = useState<{ ballot: EncryptedBallot; ms: number }>()
  const [audit, setAudit] = useState<EncryptedBallot>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  if (election.error)
    return (
      <Screen>
        <Notice tone="bad" text={election.error.message} />
      </Screen>
    )
  if (!election.data) return <Loading />
  const e = election.data
  const { registration, credential } = session

  if (!registration || !credential) {
    return (
      <Screen>
        <Notice
          tone="warn"
          text={
            registration
              ? 'Cheia de credential nu e pe acest telefon. Votul se poate trimite doar de pe telefonul cu care te-ai înregistrat.'
              : 'Trebuie să te înregistrezi cu buletinul înainte să votezi.'
          }
        />
        {!registration && <Button title="Înregistrează-te" onPress={() => router.replace({ pathname: '/scrutin/[id]/inregistrare', params: { id } })} />}
      </Screen>
    )
  }

  const groups = contestGroups(e)
  const picks = groups.map((g) => choices[g.contest.position])
  const complete = picks.every((p) => p !== undefined)
  const selected = complete ? picks.map((p) => e.candidates.find((c) => c.position === p)!) : []
  const revoting = !!session.receipt && e.allowRevote

  /** Criptează alegerea pe telefon: câte un criptotext 0/1 per candidat, dovezile ZK și semnătura. */
  const encrypt = () => {
    const { value, ms } = timed(() => prepareBallot(e, credential, groups.length === 1 ? picks[0] : picks))
    setPrepared({ ballot: value, ms })
  }

  const confirm = () => {
    if (!complete) return
    setError(undefined)
    setBusy(true)
    // lasă interfața să afișeze starea de lucru înainte de calculul sincron
    setTimeout(() => {
      try {
        encrypt()
      } catch (err) {
        setError(errorMessage(err))
      } finally {
        setBusy(false)
      }
    }, 30)
  }

  const submit = async () => {
    if (!prepared) return
    setBusy(true)
    setError(undefined)
    const done = (receipt: BallotReceipt) => {
      update({ receipt })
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
      setError(errorMessage(err))
      setBusy(false)
    }
  }

  if (audit) {
    return (
      <BenalohAudit
        election={e}
        audited={audit}
        onDone={() => {
          // buletinul auditat și-a dezvăluit r-urile, deci se aruncă; votul se recriptează cu r noi
          setAudit(undefined)
          if (complete) encrypt()
        }}
      />
    )
  }

  if (prepared && complete) {
    return (
      <BallotReview
        election={e}
        selected={selected}
        prepared={prepared}
        busy={busy}
        error={error}
        revote={e.allowRevote}
        onSubmit={submit}
        onAudit={() => setAudit(prepared.ballot)}
        onBack={() => setPrepared(undefined)}
      />
    )
  }

  return (
    <Screen>
      <View style={{ gap: 4 }}>
        <H1>{e.title}</H1>
        <P muted>{groups.length > 1 ? `Pe buletin sunt ${groups.length} scrutine: alege câte un candidat în fiecare.` : 'Alege un singur candidat.'}</P>
      </View>
      {e.status !== 'open' && <Notice tone="warn" text="Votul nu este deschis acum." />}
      {revoting && (
        <Notice
          tone="accent"
          text="Ai votat deja. Scrutinul permite revotul: dacă trimiți un vot nou, la numărare intră doar ultimul tău vot. Votul anterior rămâne pe board, marcat ca înlocuit."
        />
      )}
      {groups.map((g) => (
        <View key={g.contest.id} style={{ gap: 10 }}>
          {groups.length > 1 && <H2>{g.contest.title}</H2>}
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
      <Button
        title={busy ? 'Se criptează…' : revoting ? 'Criptează votul nou' : 'Criptează votul'}
        onPress={confirm}
        loading={busy}
        disabled={!complete || e.status !== 'open'}
      />
    </Screen>
  )
}
