// Buletinul de vot, desenat ca pe hârtie: o foaie cu colțuri aproape drepte și o căsuță pentru fiecare
// opțiune. Căsuța goală e un chenar punctat (locul ștampilei, ca pe buletinul de hârtie), ca să se vadă unde
// se atinge. Atingerea unei căsuțe pune în ea ștampila „VOTAT”; alta mutată, ștampila se mută.

import type { ReactNode } from 'react'
import { Platform, Pressable, Vibration, View } from 'react-native'
import type { Candidate } from '../../api'
import { candidateLabel } from '../../lib/format'
import { ballotRadius, makeStyles, useTheme } from '../../lib/theme'
import { Text } from '../ui'
import { Stamp } from './Stamp'

/** Foaia buletinului: titlul scrutinului sus, apoi căsuțele. */
export function BallotSheet({ kicker, title, children }: { kicker: string; title: string; children: ReactNode }) {
  const styles = useStyles()
  return (
    <View style={styles.sheet} accessibilityRole="radiogroup" accessibilityLabel={title}>
      <View style={styles.head}>
        <Text style={styles.kicker}>{kicker}</Text>
        <Text style={styles.title}>{title}</Text>
      </View>
      {children}
    </View>
  )
}

/** O căsuță de pe buletin: un candidat sau votul alb; aleasă, are ștampila. */
export function CandidateOption({ candidate, selected, onSelect }: { candidate: Candidate; selected: boolean; onSelect: () => void }) {
  const styles = useStyles()
  const { colors } = useTheme()
  const blank = candidate.kind === 'blank'
  return (
    <Pressable
      onPress={onSelect}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${candidateLabel(candidate)}${selected ? ', ales' : ''}`}
      style={({ pressed }) => [styles.box, pressed && styles.pressed]}
    >
      <View style={styles.texts}>
        <Text style={[styles.name, blank && styles.blankName]}>{candidateLabel(candidate)}</Text>
        <Text style={styles.meta}>{blank ? 'Niciun candidat; se numără separat' : candidate.description}</Text>
      </View>
      <View style={styles.stampArea}>
        {selected ? (
          <Stamp paper={colors.surface} onImpact={() => Platform.OS !== 'web' && Vibration.vibrate(18)} />
        ) : (
          <View style={styles.emptyBox} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
        )}
      </View>
    </Pressable>
  )
}

/** O căsuță deja ștampilată (la verificarea alegerii): fără atingere, fără animație. */
export function ChosenOption({ candidate, note }: { candidate: Candidate; note?: string }) {
  const styles = useStyles()
  const { colors } = useTheme()
  const blank = candidate.kind === 'blank'
  return (
    <View style={styles.box} accessible accessibilityLabel={`Ai ales: ${candidateLabel(candidate)}`}>
      <View style={styles.texts}>
        <Text style={[styles.name, blank && styles.blankName]}>{candidateLabel(candidate)}</Text>
        {(note ?? (blank ? 'Niciun candidat' : candidate.description)) ? (
          <Text style={styles.meta}>{note ?? (blank ? 'Niciun candidat' : candidate.description)}</Text>
        ) : null}
      </View>
      <View style={styles.stampArea}>
        <Stamp paper={colors.surface} animate={false} />
      </View>
    </View>
  )
}

const useStyles = makeStyles((colors) => ({
  sheet: {
    backgroundColor: colors.surface,
    borderRadius: ballotRadius,
    borderWidth: 1.5,
    borderColor: colors.line2,
    overflow: 'hidden',
  },
  head: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12, gap: 2, backgroundColor: colors.surface2 },
  kicker: { fontSize: 13, fontWeight: '600', color: colors.muted },
  title: { fontSize: 18, lineHeight: 23, fontWeight: '700', color: colors.ink },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 76,
    paddingLeft: 16,
    paddingRight: 10,
    paddingVertical: 12,
    borderTopWidth: 1.5,
    borderTopColor: colors.line2,
    backgroundColor: colors.surface,
  },
  pressed: { backgroundColor: colors.surface2 },
  texts: { flex: 1, gap: 2, paddingRight: 8 },
  name: { fontSize: 18, lineHeight: 23, fontWeight: '700', color: colors.ink },
  blankName: { color: colors.ink2, fontWeight: '600' },
  meta: { fontSize: 14, lineHeight: 19, color: colors.muted },
  stampArea: { width: 100, height: 52, alignItems: 'center', justifyContent: 'center' },
  // locul ștampilei: cât ștampila mică (Stamp, „small”), punctat, ca un chenar tipărit pe buletin
  emptyBox: { width: 88, height: 40, borderRadius: 8, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.line2 },
}))
