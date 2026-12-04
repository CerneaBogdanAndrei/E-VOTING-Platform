import { View, type ColorValue } from 'react-native'

/** Bifa, desenată din două linii (fontul aplicației nu are semnul ✓, iar un font de rezervă ar arăta altfel). */
export function CheckMark({ size = 12, color, weight }: { size?: number; color: ColorValue; weight?: number }) {
  const w = weight ?? Math.max(2, Math.round(size / 5))
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: size * 0.95,
          height: size * 0.5,
          borderLeftWidth: w,
          borderBottomWidth: w,
          borderColor: color,
          transform: [{ translateY: -size * 0.1 }, { rotate: '-45deg' }],
        }}
      />
    </View>
  )
}

/** Bifa într-un cerc plin: un pas făcut, un vot verificat. */
export function CheckBadge({ size = 22, color, on = '#fff' }: { size?: number; color: ColorValue; on?: ColorValue }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
      <CheckMark size={size * 0.48} color={on} />
    </View>
  )
}
