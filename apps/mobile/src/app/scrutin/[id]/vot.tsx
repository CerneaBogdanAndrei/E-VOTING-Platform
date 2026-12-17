// Votul: alegerea (câte o opțiune în fiecare scrutin de pe buletin), apoi verificarea alegerii, cu criptarea
// făcută singură pe telefon, și trimiterea, confirmată cu amprenta, fața sau PIN-ul (dacă blocarea e
// pornită). Opțional, auditul Benaloh. Cu revotul permis, un vot nou îl înlocuiește pe cel anterior.

import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { ballotHash, type EncryptedBallot } from '@evoting/crypto'
import { api, contestGroups, prepareBallot, recoverReceipt, submitBallot, type BallotReceipt } from '../../../api'
import { Button, H1, Loading, Notice, P, Screen } from '../../../components/ui'
import { BallotReview } from '../../../components/vote/BallotReview'
import { BenalohAudit } from '../../../components/vote/BenalohAudit'
import { BallotSheet, CandidateOption } from '../../../components/vote/CandidateOption'
import { friendlyError } from '../../../lib/errors'
import { authenticate, useConfirmWithDevice } from '../../../lib/lock'
import { cancelReminders } from '../../../lib/notifications'
import { useSession } from '../../../lib/session'
import { useSecureScreen } from '../../../lib/secure-screen'
import { unseal, VaultInvalidatedError } from '../../../lib/vault'
import type { VoterCredential } from '../../../api'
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
  // cheia de vot deschisă din seif (cu blocarea pornită), doar în memorie, cât e deschis ecranul
  const [credential, setCredential] = useState<VoterCredential>()
  const [vaultError, setVaultError] = useState<{ invalidated: boolean; text: string }>()
  // alegerea și criptarea nu apar în capturi de ecran și nici în lista aplicațiilor recente
  useSecureScreen()

  const e = election.data
  const groups = e ? contestGroups(e) : []
  const picks = groups.map((g) => choices[g.contest.position])
  const complete = groups.length > 0 && picks.every((p) => p !== undefined)

  // la verificarea alegerii, cheia de vot se deschide (din seif, cu deblocarea, dacă blocarea e pornită)
  const stored = session.credential
  useEffect(() => {
    if (stage !== 'review' || credential || !stored || vaultError) return
    let cancelled = false
    unseal(stored, () => authenticate('Deschide cheia de vot', 'strong')).then(
      (c) => !cancelled && setCredential(c),
      (err) => !cancelled && setVaultError({ invalidated: err instanceof VaultInvalidatedError, text: err instanceof Error ? err.message : String(err) }),
    )
    return () => {
      cancelled = true
    }
  }, [stage, credential, stored, vaultError])

  // apoi votul se criptează singur (după ce ecranul apucă să arate „se criptează”)
  const credentialForBallot = credential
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

  if (!session.registration || !stored) {
    return (
      <Screen footer={<Button title="Înapoi la scrutin" onPress={() => router.back()} />}>
        <Notice tone="warn" text="Înscrierea la acest scrutin nu e pe acest telefon. Apasă „Votează” pe pagina scrutinului: înscrierea se face singură." />
      </Screen>
    )
  }

  if (vaultError) {
    // cheia invalidată de Android nu se mai poate deschide: înscrierea se reface (dacă alegătorul n-a votat)
    const reregister = () => {
      update({ credential: undefined, registration: undefined })
      router.back()
    }
    return (
      <Screen
        footer={
          vaultError.invalidated ? (
            <Button title={session.receipt ? 'Înapoi la scrutin' : 'Înscrie-te din nou'} onPress={session.receipt ? () => router.back() : reregister} />
          ) : (
            <Button title="Încearcă din nou" onPress={() => setVaultError(undefined)} />
          )
        }
      >
        <Notice tone={vaultError.invalidated ? 'bad' : 'warn'} text={vaultError.text} />
      </Screen>
    )
  }

  const selected = complete ? picks.map((p) => e.candidates.find((c) => c.position === p)!) : []
  const revoting = !!session.receipt && e.allowRevote

  const submit = async () => {
    if (!prepared || !credential) return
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
      {groups.length > 1 && <H1>{e.title}</H1>}
      <P muted>
        {groups.length > 1
          ? `Pe buletin sunt ${groups.length} scrutine. Atinge căsuța aleasă în fiecare: apare ștampila. Poți s-o muți până trimiți.`
          : 'Atinge căsuța celui pe care îl alegi: apare ștampila. Poți s-o muți până trimiți votul.'}
      </P>
      {e.status !== 'open' && <Notice tone="warn" text="Votul nu este deschis acum." />}
      {revoting && (
        <Notice
          tone="accent"
          text="Ai votat deja. Dacă trimiți un vot nou, la numărare intră doar ultimul. Votul anterior rămâne în registru, marcat ca înlocuit."
        />
      )}
      {groups.map((g, i) => (
        <BallotSheet
          key={g.contest.id}
          kicker={groups.length > 1 ? `Scrutinul ${i + 1} din ${groups.length}` : 'Buletin de vot'}
          title={groups.length > 1 ? g.contest.title : e.title}
        >
          {g.candidates.map((c) => (
            <CandidateOption
              key={c.id}
              candidate={c}
              selected={choices[g.contest.position] === c.position}
              onSelect={() => setChoices((all) => ({ ...all, [g.contest.position]: c.position }))}
            />
          ))}
        </BallotSheet>
      ))}
      {error && <Notice tone="bad" text={error} />}
    </Screen>
  )
}
