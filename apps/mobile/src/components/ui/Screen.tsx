import type { ReactElement, ReactNode } from 'react'
import { ScrollView, StyleSheet, View, type RefreshControlProps } from 'react-native'
import { colors } from '../../lib/theme'
import { Footer } from './Layout'

/**
 * Conținutul unui ecran: derulabil, cu spațiere uniformă între blocuri. `footer`: butoanele principale,
 * fixate jos, ca acțiunea următoare să fie mereu la îndemâna degetului mare.
 */
export function Screen({ children, refreshControl, footer }: { children: ReactNode; refreshControl?: ReactElement<RefreshControlProps>; footer?: ReactNode }) {
  const scroll = (
    <ScrollView style={styles.screen} contentContainerStyle={styles.screenContent} refreshControl={refreshControl} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  )
  if (!footer) return scroll
  return (
    <View style={styles.screen}>
      {scroll}
      <Footer>{footer}</Footer>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  screenContent: { padding: 16, gap: 14, paddingBottom: 32 },
})
