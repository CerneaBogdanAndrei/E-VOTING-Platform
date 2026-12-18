import { ActivityIndicator, View } from 'react-native'
import { Text } from '../ui/Text'
import { ballotDigest, type EncryptedBallot } from '@evoting/crypto'
import type { Candidate, Election } from '../../api'
import { decimal, groupHash } from '../../lib/format'
import { makeStyles, mono, useTheme } from '../../lib/theme'
import { Button, CheckBadge, Details, H1, LinkButton, Notice, P, Screen } from '../ui'
import { BallotSheet, ChosenOption } from './CandidateOption'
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
  retry = false,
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
  /** Trimiterea anterioară a eșuat (de exemplu fără răspuns): butonul devine „Reîncearcă”. */
  retry?: boolean
  onSubmit: () => void
  onAudit: () => void
  onBack: () => void
}) {
  const styles = useStyles()
  const { colors } = useTheme()
  const contestTitle = (c: Candidate) => election.contests.find((x) => x.position === c.contest)?.title
  return (
    <Screen
      footer={
        <>
          <Button title={busy ? 'Se trimite…' : retry ? 'Reîncearcă' : 'Trimite votul'} onPress={onSubmit} loading={busy} disabled={!prepared} />
          <Button title="Schimbă alegerea" variant="secondary" onPress={onBack} disabled={busy} />
        </>
      }
    >
      <H1>Verifică-ți alegerea</H1>
      <BallotSheet kicker={selected.length > 1 ? 'Alegerile tale' : 'Alegerea ta'} title={election.title}>
        {selected.map((c) => (
          <ChosenOption key={c.id} candidate={c} note={selected.length > 1 ? contestTitle(c) : undefined} />
        ))}
      </BallotSheet>

      <View style={styles.status}>
        {prepared ? <CheckBadge color={colors.ok} on={colors.surface} /> : <ActivityIndicator color={colors.accent2} />}
        <Text style={[styles.statusText, prepared && { color: colors.ok }]}>
          {prepared ? 'Votul e criptat și gata de trimis' : 'Se criptează votul pe telefon…'}
        </Text>
      </View>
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

      {error && <Notice tone="bad" text={error} />}
      <P muted>
        {revote
          ? 'Până la închidere poți vota din nou; la numărare contează doar ultimul tău vot.'
          : 'După trimitere votul nu mai poate fi schimbat: se numără un singur vot de persoană.'}
      </P>
    </Screen>
  )
}

const useStyles = makeStyles((colors) => ({
  label: { fontSize: 14, color: colors.muted, fontWeight: '600' },
  status: { flexDirection: 'row', gap: 10, alignItems: 'center', marginTop: 4 },
  statusText: { fontSize: 17, fontWeight: '700', color: colors.ink2 },
  code: { ...mono, fontSize: 14, color: colors.ink2 },
}))
