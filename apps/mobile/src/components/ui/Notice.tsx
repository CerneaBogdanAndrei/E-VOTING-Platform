import { StyleSheet, View } from 'react-native'
import { Text } from './Text'
import { useTheme } from '../../lib/theme'
import { toneColors, type Tone } from './tones'

/** Mesaj de stare (informație, avertisment, eroare). Erorile sunt anunțate cititorului de ecran. */
export function Notice({ text, tone = 'neutral' }: { text: string; tone?: Tone }) {
  const { colors } = useTheme()
  const c = toneColors(colors, tone)
  return (
    <View
      style={[styles.notice, { backgroundColor: c.bg }]}
      accessibilityRole={tone === 'bad' ? 'alert' : undefined}
      accessibilityLiveRegion={tone === 'bad' || tone === 'warn' ? 'polite' : undefined}
    >
      <Text style={[styles.text, { color: tone === 'neutral' ? colors.ink2 : c.fg }]}>{text}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  notice: { borderRadius: 12, paddingVertical: 12, paddingHorizontal: 14 },
  text: { fontSize: 15, lineHeight: 22 },
})
