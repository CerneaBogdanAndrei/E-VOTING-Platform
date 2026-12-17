// După vot: confirmarea, verificarea automată în registrul public și codul de urmărire (chitanța).

import * as Clipboard from 'expo-clipboard'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Share, View } from 'react-native'
import { Text } from '../../../components/ui/Text'
import { api, verifyOwnBallot, type OwnBallotCheck } from '../../../api'
import { Button, Card, Display, LinkButton, Notice, P, Screen } from '../../../components/ui'
import { Fingerprint } from '../../../components/vote/Fingerprint'
import { Ticket } from '../../../components/vote/Ticket'
import { VerifiedSteps } from '../../../components/vote/VerifiedSteps'
import { VoteSuccess } from '../../../components/vote/VoteSuccess'
import { formatDateTime, groupHash } from '../../../lib/format'
import { useSession } from '../../../lib/session'
import { makeStyles, mono, useTheme } from '../../../lib/theme'
import { useSecureScreen } from '../../../lib/secure-screen'

const MONTHS = ['IAN.', 'FEB.', 'MAR.', 'APR.', 'MAI', 'IUN.', 'IUL.', 'AUG.', 'SEPT.', 'OCT.', 'NOV.', 'DEC.']

/** Data de pe ștampilă, ca pe una adevărată: „4 DEC. 2026”. */
const stampDate = (iso: string) => {
  const d = new Date(iso)
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}

export default function ConfirmationScreen() {
  // CNP-ul, cheile și chitanța nu apar în capturi de ecran sau în lista aplicațiilor recente
  useSecureScreen()
  const styles = useStyles()
  const { colors } = useTheme()
  const { id } = useLocalSearchParams<{ id: string }>()
  const { session, update } = useSession(id)
  const [copied, setCopied] = useState(false)
  const [check, setCheck] = useState<OwnBallotCheck | 'error'>()
  const receipt = session.receipt

  // telefonul caută singur votul în registrul public și recalculează hash-urile
  useEffect(() => {
    if (!receipt) return
    let cancelled = false
    verifyOwnBallot(api, id, receipt)
      .then((result) => {
        if (cancelled) return
        setCheck(result)
        if (result.status === 'ok') update({ verifiedAt: new Date().toISOString() })
      })
      .catch(() => !cancelled && setCheck('error'))
    return () => {
      cancelled = true
    }
    // o singură verificare per chitanță (update e stabil pentru același scrutin)
  }, [id, receipt, update])

  if (!receipt) {
    return (
      <Screen footer={<Button title="Înapoi la scrutin" onPress={() => router.dismissTo({ pathname: '/scrutin/[id]', params: { id } })} />}>
        <Notice tone="warn" text="Nu există niciun vot trimis de pe acest telefon la acest scrutin." />
      </Screen>
    )
  }

  const copy = async () => {
    await Clipboard.setStringAsync(receipt.trackingCode)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  const share = () => Share.share({ message: `Codul de urmărire al votului meu: ${receipt.trackingCode}` }).catch(() => undefined)

  return (
    <Screen
      footer={
        <>
          <Button title="Gata" onPress={() => router.dismissTo({ pathname: '/scrutin/[id]', params: { id } })} />
          <Button title="Voturile mele" variant="secondary" onPress={() => router.dismissTo('/voturi')} />
        </>
      }
    >
      <VoteSuccess caption={stampDate(receipt.receivedAt)}>
        <Display>Ai votat!</Display>
        <P muted>
          Buletinul #{receipt.seq}, primit la {formatDateTime(receipt.receivedAt)}.
        </P>
      </VoteSuccess>

      <Card style={check && check !== 'error' && check.status === 'ok' ? styles.okCard : undefined}>
        {!check ? (
          <View style={styles.row}>
            <ActivityIndicator color={colors.accent} />
            <Text style={styles.rowText}>Verificăm votul în registrul public…</Text>
          </View>
        ) : check !== 'error' && check.status === 'ok' ? (
          <>
            <Text style={styles.okText}>Verificat automat în registrul public</Text>
            <VerifiedSteps seq={check.seq} />
          </>
        ) : (
          <Text style={styles.badText}>Nu am putut verifica acum. Încearcă din nou din „Voturile mele”.</Text>
        )}
      </Card>

      <Ticket
        top={
          <>
            <Text style={styles.ticketTitle}>Chitanța votului</Text>
            <Text style={styles.ticketMeta}>Păstreaz-o: cu ea îți găsești votul oricând.</Text>
          </>
        }
        bottom={
          <>
            <View style={styles.codeHead}>
              <Text style={styles.label}>Cod de urmărire</Text>
              <Fingerprint hash={receipt.trackingCode} size="large" />
            </View>
            <Text style={styles.code} selectable>
              {groupHash(receipt.trackingCode)}
            </Text>
            <View style={styles.actions}>
              <LinkButton title={copied ? 'Copiat' : 'Copiază'} onPress={copy} />
              <LinkButton title="Trimite" onPress={share} />
            </View>
          </>
        }
      />
      <P muted>
        Codul îți găsește votul în registrul public, din aplicație sau de pe site. Nu dezvăluie pe cine ai votat, așa că îl poți păstra sau arăta fără grijă.
        Dungile colorate sunt amprenta codului: pe site, în registru, buletinul tău are aceleași culori.
      </P>
    </Screen>
  )
}

const useStyles = makeStyles((colors) => ({
  okCard: { borderColor: colors.okLine, backgroundColor: colors.okSoft },
  okText: { fontSize: 16, fontWeight: '700', color: colors.ok, lineHeight: 22 },
  badText: { fontSize: 15, color: colors.warn, lineHeight: 21 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  rowText: { fontSize: 16, color: colors.ink2 },
  ticketTitle: { fontSize: 19, fontWeight: '700', color: colors.ink },
  ticketMeta: { fontSize: 15, lineHeight: 21, color: colors.muted },
  label: { fontSize: 14, color: colors.muted, fontWeight: '600' },
  codeHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  code: { ...mono, fontSize: 17, lineHeight: 27, color: colors.ink, letterSpacing: 0.5 },
  actions: { flexDirection: 'row', gap: 28, marginTop: 4 },
}))
