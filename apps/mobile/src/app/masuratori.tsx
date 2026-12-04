// Măsurătorile pe telefonul real, cerute de planul de evaluare: criptarea buletinului cu dovezile ZK,
// verificarea lui și auditul Benaloh, de N ori, pe o cheie de test generată local (nimic nu pleacă din
// telefon). Rezultatul se copiază ca JSON și intră în docs/evaluare.

import * as Clipboard from 'expo-clipboard'
import Constants from 'expo-constants'
import { useState } from 'react'
import { Platform, View } from 'react-native'
import { Text } from '../components/ui/Text'
import { runBallotBenchmark, type BenchmarkResult, type TimingStats } from '../api'
import { Button, Card, H1, H2, Notice, P, Screen } from '../components/ui'
import { decimal, errorMessage } from '../lib/format'
import { makeStyles, mono } from '../lib/theme'

const SCENARIOS = [
  { label: '4 opțiuni (3 candidați + vot alb)', options: { candidates: 4 } },
  { label: '2 scrutine pe buletin (4 + 3 opțiuni)', options: { contests: [4, 3] } },
] as const

/** Cedează controlul ecranului între buletine, ca bara de progres să se vadă. */
const yieldToUi = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

function Row({ label, stats }: { label: string; stats: TimingStats }) {
  const styles = useStyles()
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>
        {decimal(stats.p50)} ms{' '}
        <Text style={styles.meta}>
          (p95 {decimal(stats.p95)}, max {decimal(stats.max)})
        </Text>
      </Text>
    </View>
  )
}

export default function BenchmarkScreen() {
  const styles = useStyles()
  const [iterations, setIterations] = useState(20)
  const [scenario, setScenario] = useState(0)
  const [progress, setProgress] = useState<{ done: number; total: number }>()
  const [result, setResult] = useState<BenchmarkResult>()
  const [error, setError] = useState<string>()
  const [copied, setCopied] = useState(false)
  const running = progress !== undefined && progress.done < progress.total

  const run = async () => {
    setResult(undefined)
    setError(undefined)
    setCopied(false)
    setProgress({ done: 0, total: iterations })
    try {
      const r = await runBallotBenchmark({
        ...SCENARIOS[scenario].options,
        iterations,
        onProgress: async (done, total) => {
          setProgress({ done, total })
          await yieldToUi()
        },
      })
      setResult(r)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setProgress(undefined)
    }
  }

  const copy = async () => {
    if (!result) return
    const device = { platform: Platform.OS, version: String(Platform.Version), model: Constants.deviceName ?? null }
    await Clipboard.setStringAsync(JSON.stringify({ date: new Date().toISOString(), device, scenario: SCENARIOS[scenario].label, ...result }, null, 2))
    setCopied(true)
  }

  return (
    <Screen>
      <View style={{ gap: 4 }}>
        <H1>Măsurători</H1>
        <P muted>
          Cât durează pe acest telefon criptarea unui buletin cu dovezile lui, verificarea lui și auditul Benaloh. Se folosește o cheie de test generată local;
          nu se trimite nimic.
        </P>
      </View>
      <Card>
        <H2>Buletinul</H2>
        {SCENARIOS.map((s, k) => (
          <Button key={s.label} title={s.label} variant={k === scenario ? 'primary' : 'secondary'} onPress={() => setScenario(k)} disabled={running} />
        ))}
        <H2>Repetări</H2>
        <View style={styles.choices}>
          {[10, 20, 50].map((n) => (
            <View key={n} style={{ flex: 1 }}>
              <Button title={String(n)} variant={n === iterations ? 'primary' : 'secondary'} onPress={() => setIterations(n)} disabled={running} />
            </View>
          ))}
        </View>
      </Card>
      <Button title={running ? `Se măsoară… ${progress!.done}/${progress!.total}` : 'Pornește măsurătorile'} onPress={run} loading={running} />
      {error && <Notice tone="bad" text={error} />}
      {result && (
        <Card>
          <H2>Rezultat (mediana)</H2>
          <Row label="Criptare + dovezi ZK" stats={result.encryptMs} />
          <Row label="Verificare (semnătură + dovezi)" stats={result.verifyMs} />
          <Row label="Audit Benaloh" stats={result.auditMs} />
          <Text style={styles.meta}>
            {result.iterations} buletine, {result.candidates} opțiuni{result.contests > 1 ? ` în ${result.contests} scrutine` : ''}, câte{' '}
            {decimal(result.ballotBytes / 1024)} KB; în total {decimal(result.totalMs / 1000, 2)} s.
          </Text>
          <Button title={copied ? 'Copiat' : 'Copiază rezultatul (JSON)'} variant="secondary" onPress={copy} />
        </Card>
      )}
    </Screen>
  )
}

const useStyles = makeStyles((colors) => ({
  choices: { flexDirection: 'row', gap: 8 },
  row: { paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.line, gap: 2 },
  label: { fontSize: 13, color: colors.muted, fontWeight: '600' },
  value: { ...mono, fontSize: 16, color: colors.ink },
  meta: { fontSize: 13, color: colors.muted, lineHeight: 18 },
}))
