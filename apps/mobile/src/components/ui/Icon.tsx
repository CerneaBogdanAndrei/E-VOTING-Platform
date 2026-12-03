import { StyleSheet, View, type ColorValue } from 'react-native'

export type IconName = 'ballot' | 'receipt' | 'person'

/** Iconițele filelor, desenate din forme simple (fără font de iconițe). */
export function Icon({ name, color, size = 24 }: { name: IconName; color: ColorValue; size?: number }) {
  const s = size / 24
  if (name === 'ballot')
    return (
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'flex-end' }}>
        <View style={{ position: 'absolute', top: 1 * s, width: 10 * s, height: 11 * s, borderWidth: 2 * s, borderColor: color, borderRadius: 2 * s }} />
        <View style={{ width: 22 * s, height: 11 * s, borderWidth: 2 * s, borderColor: color, borderRadius: 3 * s, backgroundColor: 'transparent' }} />
        <View style={{ position: 'absolute', bottom: 9 * s, width: 12 * s, height: 2 * s, backgroundColor: color, borderRadius: 1 }} />
      </View>
    )
  if (name === 'receipt')
    return (
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 16 * s, height: 21 * s, borderWidth: 2 * s, borderColor: color, borderRadius: 3 * s, padding: 3 * s, gap: 3 * s }}>
          <View style={[styles.line, { backgroundColor: color, height: 2 * s }]} />
          <View style={[styles.line, { backgroundColor: color, height: 2 * s, width: '70%' }]} />
          <View style={[styles.line, { backgroundColor: color, height: 2 * s, width: '85%' }]} />
        </View>
      </View>
    )
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'flex-end' }}>
      <View style={{ position: 'absolute', top: 2 * s, width: 9 * s, height: 9 * s, borderRadius: 5 * s, borderWidth: 2 * s, borderColor: color }} />
      <View
        style={{
          width: 18 * s,
          height: 9 * s,
          borderTopLeftRadius: 9 * s,
          borderTopRightRadius: 9 * s,
          borderWidth: 2 * s,
          borderBottomWidth: 0,
          borderColor: color,
          marginBottom: 1 * s,
        }}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  line: { borderRadius: 1 },
})
