// După vot: confirmarea, verificarea automată în registrul public și codul de urmărire (chitanța).

import * as Clipboard from 'expo-clipboard'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Share, StyleSheet, Text, View } from 'react-native'
import { api, verifyOwnBallot, type OwnBallotCheck } from '../../../api'
import { Button, Card, H1, LinkButton, Notice, P, Screen } from '../../../components/ui'
import { formatDateTime, groupHash } from '../../../lib/format'
import { useSession } from '../../../lib/session'
import { colors, mono } from '../../../lib/theme'

export default function ConfirmationScreen() {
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
      <View style={styles.hero}>
        <View style={styles.check}>
          <Text style={styles.checkMark}>✓</Text>
        </View>
        <H1>Ai votat!</H1>
        <P muted>
          Buletinul #{receipt.seq}, primit la {formatDateTime(receipt.receivedAt)}.
        </P>
      </View>

      <Card style={check && check !== 'error' && check.status === 'ok' ? styles.okCard : undefined}>
        {!check ? (
          <View style={styles.row}>
            <ActivityIndicator color={colors.accent} />
            <Text style={styles.rowText}>Verificăm votul în registrul public…</Text>
          </View>
        ) : check !== 'error' && check.status === 'ok' ? (
          <Text style={styles.okText}>✓ Votul tău e în registrul public, exact cum a plecat de pe telefon.</Text>
        ) : (
          <Text style={styles.badText}>Nu am putut verifica acum. Încearcă din nou din „Voturile mele”.</Text>
        )}
      </Card>

      <Card>
        <Text style={styles.label}>Cod de urmărire</Text>
        <Text style={styles.code} selectable>
          {groupHash(receipt.trackingCode)}
        </Text>
        <View style={styles.actions}>
          <LinkButton title={copied ? 'Copiat' : 'Copiază'} onPress={copy} />
          <LinkButton title="Trimite" onPress={share} />
        </View>
      </Card>
      <P muted>
        Codul e chitanța ta: cu el îți găsești votul în registrul public, oricând, din aplicație sau de pe site. Nu dezvăluie pe cine ai votat, așa că îl poți
        păstra sau arăta fără grijă.
      </P>
    </Screen>
  )
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: 8, paddingVertical: 16 },
  check: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.ok,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: { fontSize: 40, color: '#fff', fontWeight: '800' },
  okCard: { borderColor: colors.okLine, backgroundColor: colors.okSoft },
  okText: { fontSize: 15, fontWeight: '600', color: colors.ok, lineHeight: 21 },
  badText: { fontSize: 15, color: colors.warn, lineHeight: 21 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  rowText: { fontSize: 15, color: colors.ink2 },
  label: { fontSize: 13, color: colors.muted, fontWeight: '600' },
  code: { ...mono, fontSize: 16, lineHeight: 26, color: colors.ink, letterSpacing: 0.5 },
  actions: { flexDirection: 'row', gap: 24 },
})
