// „Ai votat!”: ștampila mare „VOTAT” cade pe o foaie, iar telefonul vibrează scurt exact când atinge hârtia,
// ca o ștampilă apăsată pe buletin. Cu „mai puține animații” cerut din setări, ștampila apare direct.

import type { ReactNode } from 'react'
import { Platform, Vibration, View } from 'react-native'
import { makeStyles, useTheme } from '../../lib/theme'
import { Stamp } from './Stamp'

export function VoteSuccess({ caption, children }: { caption?: string; children?: ReactNode }) {
  const styles = useStyles()
  const { colors } = useTheme()
  const impact = () => {
    if (Platform.OS !== 'web') Vibration.vibrate(45)
  }
  return (
    <View style={styles.hero}>
      <View style={styles.sheet}>
        <Stamp size="large" paper={colors.surface} caption={caption} onImpact={impact} />
      </View>
      <View style={styles.text}>{children}</View>
    </View>
  )
}

const useStyles = makeStyles((colors) => ({
  hero: { gap: 18, paddingTop: 4 },
  // foaia pe care se pune ștampila: hârtia buletinului, cu ștampila în mijloc
  sheet: {
    height: 172,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  text: { gap: 6 },
}))
