// Verificarea votului: votul trimis de pe acest telefon se verifică singur (registrul public, hash-urile
// recalculate local, votul înlocuit la revot). Mai jos, oricine poate căuta un alt cod de urmărire.

import { useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { Text } from '../../../components/ui/Text'
import { checkOwnEntry, normalizeTrackingCode } from '@evoting/crypto'
import { api, ApiError, verifyOwnBallot, type BoardEntry, type FinalCheck, type OwnBallotCheck } from '../../../api'
import { KeyValueRow } from '../../../components/identity/KeyValueRow'
import { Button, Card, Details, Field, H2, Notice, P, Screen } from '../../../components/ui'
import { VerifiedSteps } from '../../../components/vote/VerifiedSteps'
import { errorMessage, formatDateTime, shortHash } from '../../../lib/format'
import { useSession } from '../../../lib/session'
import { makeStyles, mono, useTheme } from '../../../lib/theme'
import { useSecureScreen } from '../../../lib/secure-screen'

export default function VerifyScreen() {
  // CNP-ul, cheile și chitanța nu apar în capturi de ecran sau în lista aplicațiilor recente
  useSecureScreen()
  const { id } = useLocalSearchParams<{ id: string }>()
  const { session, update } = useSession(id)
  const receipt = session.receipt
  const markVerified = useCallback(() => update({ verifiedAt: new Date().toISOString() }), [update])
  // „Încearcă din nou” montează din nou verificarea (cheia nouă o pornește de la zero)
  const [attempt, setAttempt] = useState(0)

  return (
    <Screen>
      {session.finalCheck && session.finalCheck.status !== 'not-tallied' && <FinalCheckDetails check={session.finalCheck} />}
      {receipt ? <OwnVote key={attempt} electionId={id} receipt={receipt} onVerified={markVerified} onRetry={() => setAttempt((n) => n + 1)} /> : null}
      <SearchCode electionId={id} ownCode={receipt?.trackingCode} ownBallotHash={receipt?.ballotHash} />
    </Screen>
  )
}

/** Verificarea finală, făcută singură după numărare: ce s-a verificat și când. */
function FinalCheckDetails({ check }: { check: FinalCheck }) {
  const styles = useStyles()
  return (
    <Card style={check.counted ? styles.okCard : styles.badCard}>
      <H2>{check.counted ? 'Votul tău a fost numărat' : 'Verificarea finală'}</H2>
      <P>{check.detail}</P>
      {check.failedSteps && check.failedSteps.length > 0 && (
        <View style={{ gap: 4 }}>
          {check.failedSteps.map((step) => (
            <Text key={step} style={styles.rowText}>
              • {step}
            </Text>
          ))}
        </View>
      )}
      <Details title="Ce s-a verificat">
        <P muted>
          Codul tău de urmărire e în registrul închis, cu hash-urile recalculate pe telefon; e ultimul tău vot (la revot); verificatorul public a refăcut tot
          scrutinul: cheile, înregistrările, fiecare buletin, agregatul și decriptarea, deci rezultatul publicat include votul tău. Marca de timp a registrului
          se verifică pe site și cu CLI-ul.
        </P>
      </Details>
      <Text style={styles.rowText}>Verificat pe {formatDateTime(check.at)}.</Text>
    </Card>
  )
}

/** Votul de pe acest telefon: căutat și verificat automat. */
function OwnVote({
  electionId,
  receipt,
  onVerified,
  onRetry,
}: {
  electionId: string
  receipt: NonNullable<ReturnType<typeof useSession>['session']['receipt']>
  onVerified: () => void
  onRetry: () => void
}) {
  const styles = useStyles()
  const { colors } = useTheme()
  const [check, setCheck] = useState<OwnBallotCheck | { status: 'error'; reason: string }>()

  useEffect(() => {
    let cancelled = false
    verifyOwnBallot(api, electionId, receipt)
      .then((result) => {
        if (cancelled) return
        setCheck(result)
        if (result.status === 'ok') onVerified()
      })
      .catch((err) => !cancelled && setCheck({ status: 'error', reason: errorMessage(err) }))
    return () => {
      cancelled = true
    }
  }, [electionId, receipt, onVerified])

  const tone = check?.status === 'ok' ? styles.okCard : check?.status === 'missing' || check?.status === 'modified' ? styles.badCard : undefined
  return (
    <Card style={tone}>
      <H2>Votul tău</H2>
      {!check && (
        <View style={styles.row}>
          <ActivityIndicator color={colors.accent} />
          <Text style={styles.rowText}>Se caută în registrul public…</Text>
        </View>
      )}
      {check?.status === 'ok' && (
        <>
          <Text style={styles.okText}>Votul tău e în registrul public, exact cum a plecat de pe telefon.</Text>
          <VerifiedSteps seq={check.seq} />
          {check.supersededBy && <Notice tone="accent" text={`Ai votat din nou (poziția #${check.supersededBy}). La numărare contează ultimul tău vot.`} />}
        </>
      )}
      {check?.status === 'missing' && (
        <Notice tone="bad" text="Votul tău NU e în registrul public. Anunță comisia electorală și arată-i codul de urmărire de mai jos." />
      )}
      {check?.status === 'modified' && (
        <Notice tone="bad" text={`Votul din registru NU corespunde celui trimis: ${check.reason}. Anunță comisia electorală.`} />
      )}
      {check?.status === 'error' && (
        <>
          <Notice tone="warn" text={`Nu am putut verifica acum: ${check.reason}`} />
          <Button title="Încearcă din nou" variant="secondary" onPress={onRetry} />
        </>
      )}
      <KeyValueRow label="Trimis" value={formatDateTime(receipt.receivedAt)} />
      <KeyValueRow label="Cod de urmărire" value={shortHash(receipt.trackingCode, 10, 6)} mono />
      <Details title="Ce verifică telefonul">
        <P muted>
          Caută în registrul public intrarea cu codul tău, recalculează pe telefon hash-ul ei (care depinde și de toate voturile dinainte) și compară conținutul
          cu amprenta buletinului păstrată la trimitere. Dacă cineva ar fi șters sau modificat votul, verificarea ar eșua.
        </P>
      </Details>
    </Card>
  )
}

/** Căutarea oricărui cod de urmărire (al tău, de pe alt telefon, sau al altcuiva care ți l-a arătat). */
function SearchCode({ electionId, ownCode, ownBallotHash }: { electionId: string; ownCode?: string; ownBallotHash?: string }) {
  const styles = useStyles()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [found, setFound] = useState<{ entry: BoardEntry; ok: boolean; text: string }>()
  const [error, setError] = useState<string>()

  const search = async () => {
    setBusy(true)
    setFound(undefined)
    setError(undefined)
    try {
      const trackingCode = normalizeTrackingCode(code)
      const entry = await api.findBallot(electionId, trackingCode)
      const check = checkOwnEntry(electionId, entry, { trackingCode, ballotHash: trackingCode === ownCode ? ownBallotHash : undefined })
      setFound({ entry, ok: check.ok, text: check.ok ? 'Hash-urile recalculate pe telefon corespund codului.' : check.reason })
    } catch (err) {
      setError(err instanceof ApiError && err.status === 404 ? 'Niciun vot cu acest cod. Verifică dacă l-ai copiat întreg.' : errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={{ gap: 10 }}>
      <H2>{ownCode ? 'Caută alt cod de urmărire' : 'Caută un cod de urmărire'}</H2>
      <P muted>Registrul public conține toate voturile, criptate. Oricine poate căuta un cod ca să confirme că votul a ajuns și n-a fost modificat.</P>
      <Field
        label="Cod de urmărire"
        value={code}
        onChangeText={setCode}
        autoCapitalize="none"
        autoCorrect={false}
        multiline
        placeholder="64 de caractere"
        style={[mono, { fontSize: 14, paddingVertical: 12 }]}
      />
      <Button title="Caută în registru" variant="secondary" onPress={search} loading={busy} disabled={!code.trim()} />
      {found && (
        <Card style={found.ok ? styles.okCard : styles.badCard}>
          <Text style={found.ok ? styles.okText : styles.badText}>
            {found.ok ? `Votul #${found.entry.seq} e în registru` : 'Intrarea nu corespunde codului'}
          </Text>
          <KeyValueRow label="Primit" value={formatDateTime(found.entry.receivedAt)} />
          <KeyValueRow label="Hash anterior" value={shortHash(found.entry.prevHash)} mono />
          <Text style={styles.note}>{found.text}</Text>
        </Card>
      )}
      {error && <Notice tone="bad" text={error} />}
    </View>
  )
}

const useStyles = makeStyles((colors) => ({
  okCard: { borderColor: colors.okLine, backgroundColor: colors.okSoft },
  badCard: { borderColor: colors.badLine, backgroundColor: colors.badSoft },
  okText: { fontSize: 15, fontWeight: '600', color: colors.ok, lineHeight: 21 },
  badText: { fontSize: 15, fontWeight: '600', color: colors.bad, lineHeight: 21 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  rowText: { fontSize: 15, color: colors.ink2 },
  note: { fontSize: 13, lineHeight: 19, color: colors.ink2 },
}))
