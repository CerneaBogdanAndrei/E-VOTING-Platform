import { StyleSheet, Text, View } from 'react-native'
import { ballotDigest, type EncryptedBallot } from '@evoting/crypto'
import type { Candidate, Election } from '../../api'
import { candidateLabel, groupHash } from '../../lib/format'
import { colors, mono } from '../../lib/theme'
import { Button, Card, H1, H2, LinkButton, Notice, P, Screen } from '../ui'

/** Ecranul de confirmare: opțiunile alese (câte una per scrutin), buletinul criptat și butoanele trimite / auditează / înapoi. */
export function BallotReview({
  election,
  selected,
  prepared,
  busy,
  error,
  revote,
  onSubmit,
  onAudit,
  onBack,
}: {
  election: Election
  selected: Candidate[]
  prepared: { ballot: EncryptedBallot; ms: number }
  busy: boolean
  error?: string
  revote: boolean
  onSubmit: () => void
  onAudit: () => void
  onBack: () => void
}) {
  return (
    <Screen>
      <H1>Confirmă votul</H1>
      <Card style={{ borderColor: colors.accent, borderWidth: 2, padding: 15, gap: 8 }}>
        {selected.map((c) => (
          <View key={c.id}>
            <Text style={styles.label}>{selected.length > 1 ? (election.contests.find((x) => x.position === c.contest)?.title ?? 'Ai ales') : 'Ai ales'}</Text>
            <Text style={styles.chosen}>{candidateLabel(c)}</Text>
            <Text style={styles.meta}>{c.kind === 'blank' ? 'niciun candidat' : c.description}</Text>
          </View>
        ))}
      </Card>
      <Card>
        <H2>Buletinul criptat</H2>
        <P muted>
          Criptat pe telefon în {prepared.ms} ms: {election.candidates.length} criptotexte ElGamal, câte o dovadă că fiecare e 0 sau 1 și{' '}
          {selected.length > 1 ? `câte o dovadă că suma e 1 în fiecare din cele ${selected.length} scrutine` : 'o dovadă că suma e 1'}. Serverul va verifica
          dovezile fără să afle pe cine ai votat.
        </P>
        <Text style={styles.label}>Amprenta buletinului</Text>
        <Text style={styles.code}>{groupHash(ballotDigest(prepared.ballot.ballot)).slice(0, 35)}…</Text>
      </Card>
      {error && <Notice tone="bad" text={error} />}
      <Button title="Trimite votul" onPress={onSubmit} loading={busy} />
      <Button title="Verifică întâi criptarea (Benaloh)" variant="secondary" onPress={onAudit} disabled={busy} />
      <LinkButton title="Înapoi la listă" onPress={onBack} />
      <P muted>
        {revote
          ? 'Scrutinul permite revotul: până la închidere poți vota din nou, iar la numărare contează doar ultimul tău vot.'
          : 'După trimitere votul nu mai poate fi schimbat: contează un singur vot per credential.'}
      </P>
    </Screen>
  )
}

const styles = StyleSheet.create({
  label: { fontSize: 13, color: colors.muted, fontWeight: '600' },
  chosen: { fontSize: 22, fontWeight: '700', color: colors.ink },
  meta: { fontSize: 13, color: colors.muted, lineHeight: 18 },
  code: { ...mono, fontSize: 14, color: colors.ink2 },
})
