// Amprenta de culoare a unui cod de urmărire: patru dungi calculate din hash, exact ca pe site (aceeași funcție,
// hashColors din @evoting/api). Alegătorul își recunoaște buletinul în registrul public de pe site dintr-o privire;
// dovada rămâne compararea codului întreg. E decorativă pentru cititoarele de ecran.

import { View } from 'react-native'
import { hashColors } from '../../api'
import { makeStyles, useTheme } from '../../lib/theme'

export function Fingerprint({ hash, size = 'small' }: { hash: string; size?: 'small' | 'large' }) {
  const styles = useStyles()
  const { scheme } = useTheme()
  const large = size === 'large'
  return (
    <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {hashColors(hash, scheme).map((c, i) => (
        <View key={i} style={[styles.bar, large && styles.barLarge, { backgroundColor: c }]} />
      ))}
    </View>
  )
}

const useStyles = makeStyles(() => ({
  row: { flexDirection: 'row', gap: 3 },
  bar: { width: 6, height: 16, borderRadius: 2 },
  barLarge: { width: 9, height: 22, borderRadius: 3 },
}))
