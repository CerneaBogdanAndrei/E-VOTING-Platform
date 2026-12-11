import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { useTheme } from '../../lib/theme'

export function Loading() {
  const { colors } = useTheme()
  return (
    <View style={styles.center} accessible accessibilityLabel="Se încarcă" accessibilityLiveRegion="polite">
      <ActivityIndicator color={colors.accent} />
    </View>
  )
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40 },
})
