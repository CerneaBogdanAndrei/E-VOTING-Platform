// Serverul aplicației: cel integrat (totul pe telefon, pentru demonstrații) sau serverul instalat de
// instituția care organizează votul. Schimbarea se aplică la repornirea aplicației.

import { reloadAppAsync } from 'expo'
import { useState } from 'react'
import { Alert, View } from 'react-native'
import { Text } from '../../components/ui/Text'
import { server } from '../../api'
import { checkServerHealth, checkServerUrl, saveServerChoice, type ServerChoice } from '../../api/config'
import { Button, Card, Field, Notice, P, Row, Screen, Section } from '../../components/ui'
import { clearLocalServer } from '../../lib/local-server'
import { cancelAllReminders } from '../../lib/notifications'
import { useClearSessions } from '../../lib/session'
import { makeStyles } from '../../lib/theme'

export default function ServerScreen() {
  const clearSessions = useClearSessions()
  const [kind, setKind] = useState<ServerChoice['kind']>(server.kind)
  const [url, setUrl] = useState(server.kind === 'remote' ? server.url : '')
  const [test, setTest] = useState<{ ok: boolean; text: string }>()
  const [busy, setBusy] = useState(false)

  const checked = kind === 'remote' ? checkServerUrl(url) : null
  const choice: ServerChoice | null = kind === 'local' ? { kind: 'local' } : checked?.ok ? { kind: 'remote', url: checked.url } : null
  const unchanged = !!choice && (choice.kind === 'local' ? server.kind === 'local' : server.kind === 'remote' && server.url === choice.url)

  const runTest = async () => {
    if (!checked?.ok) return
    setBusy(true)
    setTest(undefined)
    setTest(await checkServerHealth(checked.url))
    setBusy(false)
  }

  const apply = () => {
    if (!choice) return
    saveServerChoice(choice)
    void reloadAppAsync('Serverul s-a schimbat')
  }

  const resetDemo = () =>
    Alert.alert(
      'Reîncepi demonstrația?',
      'Scrutinele serverului integrat se generează din nou, cu datele de azi. Voturile și chitanțele de pe serverul integrat se șterg; profilul rămâne.',
      [
        { text: 'Anulează', style: 'cancel' },
        {
          text: 'Reîncepe',
          style: 'destructive',
          onPress: async () => {
            clearLocalServer()
            await clearSessions()
            await cancelAllReminders().catch(() => undefined)
            void reloadAppAsync('Date demonstrative noi')
          },
        },
      ],
    )

  return (
    <Screen footer={<Button title="Salvează și repornește aplicația" onPress={apply} disabled={!choice || unchanged} />}>
      <Choice
        selected={kind === 'local'}
        onPress={() => setKind('local')}
        title="Integrat în aplicație"
        text="Un server complet rulează chiar pe telefon, cu aceleași reguli și aceeași criptografie ca serverul real. Datele rămân doar pe acest telefon. Bun pentru demonstrații: orice buletin valid poate vota."
      />
      <Choice
        selected={kind === 'remote'}
        onPress={() => setKind('remote')}
        title="Serverul instituției"
        text="Serverul instalat de cei care organizează votul (de exemplu universitatea), cu lista alegătorilor importată de comisia electorală."
      />

      {kind === 'remote' && (
        <>
          <Field
            label="Adresa serverului"
            value={url}
            onChangeText={(v) => {
              setUrl(v)
              setTest(undefined)
            }}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            placeholder="https://vot.universitate.ro"
            error={url.trim() && checked && !checked.ok ? checked.reason : undefined}
            hint="Pentru un server pornit pe calculator, în aceeași rețea Wi-Fi: http://192.168.…:3000"
          />
          <Button title="Testează conexiunea" variant="secondary" onPress={runTest} loading={busy} disabled={!checked?.ok} />
          {test && <Notice tone={test.ok ? 'ok' : 'bad'} text={test.text} />}
        </>
      )}

      <P muted>Voturile și chitanțele se păstrează separat pentru fiecare server, așa că poți trece de la unul la altul fără să pierzi nimic.</P>

      {server.kind === 'local' && (
        <Section title="Demonstrație" footer="Scrutinele de demonstrație sunt relative la data primei porniri; reîncepe ca să le ai din nou deschise azi.">
          <Row title="Reîncepe demonstrația" subtitle="Scrutine noi, cu datele de azi" onPress={resetDemo} last />
        </Section>
      )}
    </Screen>
  )
}

function Choice({ selected, onPress, title, text }: { selected: boolean; onPress: () => void; title: string; text: string }) {
  const styles = useStyles()
  return (
    <Card onPress={onPress} selected={selected}>
      <View style={styles.head}>
        <View style={[styles.radio, selected && styles.radioOn]}>{selected && <View style={styles.radioDot} />}</View>
        <Text style={styles.title}>{title}</Text>
      </View>
      <Text style={styles.text}>{text}</Text>
    </Card>
  )
}

const useStyles = makeStyles((colors) => ({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.line2, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.accent },
  radioDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: colors.accent },
  title: { fontSize: 17, fontWeight: '700', color: colors.ink },
  text: { fontSize: 14, lineHeight: 20, color: colors.ink2 },
}))
