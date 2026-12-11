// Ștampila „VOTAT”: semnul pe care orice alegător din România îl pune pe buletinul de hârtie. În aplicație
// apare în căsuța candidatului ales și, mare, la „Ai votat!”. E singurul element îndrăzneț al interfeței:
// tușul albastru, chenarul dublu, ușor rotită, cu mici goluri de cerneală, ca o ștampilă apăsată de mână.
// Când e pusă, „cade” pe hârtie (o apăsare scurtă, pe firul nativ); cu „mai puține animații”, apare direct.

import { useEffect, useState } from 'react'
import { Animated, Easing, StyleSheet, View } from 'react-native'
import { useTheme } from '../../lib/theme'
import { Text, useReducedMotion } from '../ui'

const SIZES = {
  small: { w: 92, h: 42, text: 17, spacing: 2.5, outer: 2.5, inner: 1.2, gap: 3, radius: 8, caption: 0 },
  large: { w: 220, h: 112, text: 44, spacing: 6, outer: 5, inner: 2, gap: 6, radius: 14, caption: 12 },
}

/** Golurile de cerneală: poziții fixe (aceeași ștampilă arată la fel de fiecare dată). */
const SPECKS = [
  [0.08, 0.2, 1],
  [0.17, 0.82, 0.7],
  [0.31, 0.12, 0.8],
  [0.44, 0.9, 1.1],
  [0.52, 0.06, 0.6],
  [0.63, 0.86, 0.8],
  [0.76, 0.16, 1],
  [0.88, 0.74, 0.7],
  [0.95, 0.4, 0.9],
  [0.03, 0.58, 0.8],
  [0.36, 0.5, 0.5],
  [0.7, 0.55, 0.6],
] as const

export function Stamp({
  size = 'small',
  paper,
  caption,
  animate = true,
  onImpact,
}: {
  size?: keyof typeof SIZES
  /** Culoarea hârtiei de sub ștampilă (golurile de cerneală o lasă să se vadă). */
  paper: string
  /** Rândul mic de sub „VOTAT” (doar la ștampila mare), de exemplu data. */
  caption?: string
  animate?: boolean
  /** În momentul în care ștampila atinge hârtia (pentru vibrație). */
  onImpact?: () => void
}) {
  const { colors, scheme } = useTheme()
  const reduced = useReducedMotion()
  const s = SIZES[size]
  // noaptea, tușul se luminează, ca să se vadă pe hârtia închisă
  const ink = scheme === 'dark' ? colors.accent2 : colors.accent
  const [t] = useState(() => new Animated.Value(animate ? 0 : 1))

  useEffect(() => {
    if (!animate || reduced) {
      t.setValue(1)
      onImpact?.()
      return
    }
    const anim = Animated.timing(t, { toValue: 1, duration: size === 'large' ? 260 : 170, easing: Easing.in(Easing.quad), useNativeDriver: true })
    anim.start(({ finished }) => finished && onImpact?.())
    return () => anim.stop()
    // ștampila se pune o singură dată, la afișare
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const scale = t.interpolate({ inputRange: [0, 1], outputRange: [size === 'large' ? 1.8 : 1.5, 1] })
  const opacity = t.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 0.6, 0.94] })

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.wrap, { width: s.w, height: s.h, opacity, transform: [{ rotate: '-7deg' }, { scale }] }]}
    >
      <View style={[styles.outer, { borderColor: ink, borderWidth: s.outer, borderRadius: s.radius, padding: s.gap }]}>
        <View style={[styles.inner, { borderColor: ink, borderWidth: s.inner, borderRadius: Math.max(2, s.radius - s.gap) }]}>
          <Text allowFontScaling={false} style={{ color: ink, fontSize: s.text, lineHeight: s.text * 1.05, fontWeight: '800', letterSpacing: s.spacing }}>
            VOTAT
          </Text>
          {s.caption > 0 && caption ? (
            <Text allowFontScaling={false} style={{ color: ink, fontSize: s.caption, fontWeight: '700', letterSpacing: 1.5, marginTop: 2 }}>
              {caption}
            </Text>
          ) : null}
        </View>
      </View>
      {SPECKS.map(([x, y, r], i) => (
        <View
          key={i}
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: x * s.w,
            top: y * s.h,
            width: r * (size === 'large' ? 4 : 2),
            height: r * (size === 'large' ? 4 : 2),
            borderRadius: 4,
            backgroundColor: paper,
            opacity: 0.85,
          }}
        />
      ))}
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'stretch', justifyContent: 'center' },
  outer: { flex: 1 },
  inner: { flex: 1, alignItems: 'center', justifyContent: 'center' },
})
