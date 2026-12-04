import { useState } from 'react'
import { View } from 'react-native'
import { Text } from '../ui/Text'
import { fullName, maskCnp, sourceLabel, type Identity } from '../../lib/profile'
import { makeStyles, mono, useTheme } from '../../lib/theme'
import { Tag } from '../ui'

const dmy = (iso: string | null) => (iso ? iso.split('-').reverse().join('.') : '—')

/** Buletinul din profil, desenat ca un card: numele, CNP-ul (ascuns implicit), documentul și cum a fost citit. */
export function IdentityCard({ identity, revealCnp }: { identity: Identity; revealCnp?: boolean }) {
  const styles = useStyles()
  const [now] = useState(Date.now)
  const expired = !!identity.expiryDate && Date.parse(identity.expiryDate) < now
  return (
    <View style={styles.card} accessible accessibilityLabel={`Buletinul lui ${fullName(identity)}`}>
      <View style={styles.head}>
        <Text style={styles.country}>Carte de identitate</Text>
        {identity.chip && <View style={styles.chip} />}
      </View>
      <Text style={styles.name}>{fullName(identity)}</Text>
      <View style={styles.grid}>
        <Field label="CNP" value={revealCnp ? identity.cnp : maskCnp(identity.cnp)} mono />
        <Field label="Document" value={identity.documentNumber ?? '—'} mono />
        <Field label="Data nașterii" value={dmy(identity.birthDate)} />
        <Field label="Valabil până la" value={dmy(identity.expiryDate)} bad={expired} />
      </View>
      <Tag label={sourceLabel[identity.source]} tone={identity.source === 'nfc' ? 'ok' : 'neutral'} />
      {expired && <Text style={styles.expired}>Buletinul e expirat. Unele scrutine îl pot refuza.</Text>}
    </View>
  )
}

function Field({ label, value, mono: isMono, bad }: { label: string; value: string; mono?: boolean; bad?: boolean }) {
  const styles = useStyles()
  const { colors } = useTheme()
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.value, isMono && mono, bad && { color: colors.bad }]}>{value}</Text>
    </View>
  )
}

const useStyles = makeStyles((colors) => ({
  card: {
    backgroundColor: colors.accentSoft,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.accentLine,
    padding: 18,
    gap: 12,
  },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  country: { fontSize: 14, fontWeight: '700', color: colors.accent2 },
  chip: { width: 30, height: 22, borderRadius: 5, backgroundColor: '#d9b44a', borderWidth: 1, borderColor: '#b8932f' },
  name: { fontSize: 24, lineHeight: 29, fontWeight: '800', letterSpacing: -0.3, color: colors.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 10 },
  field: { width: '50%', gap: 2, paddingRight: 8 },
  label: { fontSize: 13, color: colors.muted },
  value: { fontSize: 16, fontWeight: '600', color: colors.ink },
  expired: { fontSize: 14, color: colors.bad },
}))
