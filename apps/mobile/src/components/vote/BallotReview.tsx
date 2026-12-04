import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import { ballotDigest, type EncryptedBallot } from '@evoting/crypto'
import type { Candidate, Election } from '../../api'
import { candidateLabel, decimal, groupHash } from '../../lib/format'
import { colors, mono } from '../../lib/theme'
import { Button, Card, Details, H1, LinkButton, Notice, P, Screen } from '../ui'
import { CipherPreview } from './CipherPreview'

/**
 * Verificarea alegerii înainte de trimitere: opțiunile alese (câte una per scrutin de pe buletin), starea
 * criptării (se face singură, pe telefon) și trimiterea. Detaliile criptografice stau sub „Detalii tehnice”.
 */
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
  /** null cât timp se criptează. */
  prepared: { ballot: EncryptedBallot; ms: number } | null
  busy: boolean
  error?: string
  revote: boolean
  onSubmit: () => void
  onAudit: () => void
  onBack: () => void
}) {
  const contestTitle = (c: Candidate) => election.contests.find((x) => x.position === c.contest)?.title
  return (
    <Screen
      footer={
        <>
          <Button title={busy ? 'Se trimite…' : 'Trimite votul'} onPress={onSubmit} loading={busy} disabled={!prepared} />
          <Button title="Schimbă alegerea" variant="secondary" onPress={onBack} disabled={busy} />
        </>
      }
    >
      <H1>Verifică-ți alegerea</H1>
      <Card style={styles.choice}>
        {selected.map((c) => (
          <View key={c.id} style={{ gap: 2 }}>
            <Text style={styles.label}>{selected.length > 1 ? contestTitle(c) : 'Ai ales'}</Text>
            <Text style={styles.chosen}>{candidateLabel(c)}</Text>
            {(c.kind === 'blank' || c.description) && <Text style={styles.meta}>{c.kind === 'blank' ? 'Niciun candidat' : c.description}</Text>}
          </View>
        ))}
      </Card>

      <Card style={prepared ? styles.sealed : undefined}>
        {prepared ? (
          <Text style={styles.sealedTitle}>Votul e criptat și gata de trimis</Text>
        ) : (
          <View style={styles.working}>
            <ActivityIndicator color={colors.accent} />
            <Text style={styles.workingText}>Se criptează votul pe telefon…</Text>
          </View>
        )}
        {/* în aceeași poziție în ambele stări: amestecarea continuă direct cu așezarea cifrelor */}
        <CipherPreview ballot={prepared?.ballot.ballot ?? null} options={election.candidates.length} />
        {prepared && (
          <>
            <P>Alegerea ta a fost criptată pe telefon, în {decimal(prepared.ms / 1000, 2)} s. Nimeni nu o poate citi, nici serverul, nici comisia.</P>
            <Details>
              <P muted>
                {election.candidates.length} criptotexte ElGamal (câte unul pentru fiecare opțiune), câte o dovadă că fiecare e 0 sau 1 și{' '}
                {selected.length > 1 ? `câte o dovadă că suma e 1 în fiecare din cele ${selected.length} scrutine` : 'o dovadă că suma e 1'}. Serverul verifică
                dovezile fără să afle alegerea, iar buletinul e semnat cu cheia ta pentru acest scrutin.
              </P>
              <Text style={styles.label}>Amprenta buletinului</Text>
              <Text style={styles.code}>{groupHash(ballotDigest(prepared.ballot.ballot)).slice(0, 35)}…</Text>
              <LinkButton title="Verifică întâi criptarea (audit Benaloh)" onPress={onAudit} />
            </Details>
          </>
        )}
      </Card>

      {error && <Notice tone="bad" text={error} />}
      <P muted>
        {revote
          ? 'Până la închidere poți vota din nou; la numărare contează doar ultimul tău vot.'
          : 'După trimitere votul nu mai poate fi schimbat: se numără un singur vot de persoană.'}
      </P>
    </Screen>
  )
}

const styles = StyleSheet.create({
  choice: { borderColor: colors.accent, borderWidth: 2, padding: 17, gap: 12 },
  label: { fontSize: 13, color: colors.muted, fontWeight: '600' },
  chosen: { fontSize: 24, fontWeight: '800', color: colors.ink },
  meta: { fontSize: 14, color: colors.muted, lineHeight: 19 },
  sealed: { borderColor: colors.okLine, backgroundColor: colors.okSoft },
  sealedTitle: { fontSize: 16, fontWeight: '700', color: colors.ok },
  working: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 2 },
  workingText: { fontSize: 15, color: colors.ink2 },
  code: { ...mono, fontSize: 14, color: colors.ink2 },
})
