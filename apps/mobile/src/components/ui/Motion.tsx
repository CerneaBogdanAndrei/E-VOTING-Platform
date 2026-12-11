// Mișcarea din aplicație, cu Animated din React Native (fără biblioteci în plus). Toate animațiile se opresc
// dacă alegătorul a cerut „mai puține animații” în setările de accesibilitate ale telefonului.

import { useEffect, useState, type ReactNode } from 'react'
import { AccessibilityInfo, Animated, Easing, View, type ColorValue, type StyleProp, type ViewStyle } from 'react-native'
import { makeStyles, useTheme } from '../../lib/theme'

/** `true` dacă telefonul cere mai puține animații (Setări → Accesibilitate). */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    let alive = true
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => alive && setReduced(value))
      .catch(() => undefined)
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced)
    return () => {
      alive = false
      sub.remove()
    }
  }, [])
  return reduced
}

/** Apare lin, urcând puțin; `delay` pentru apariții în cascadă. */
export function FadeIn({ children, delay = 0, style }: { children: ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion()
  const [t] = useState(() => new Animated.Value(0))
  useEffect(() => {
    if (reduced) {
      t.setValue(1)
      return
    }
    const anim = Animated.timing(t, { toValue: 1, duration: 420, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true })
    anim.start()
    return () => anim.stop()
  }, [t, delay, reduced])
  const translateY = t.interpolate({ inputRange: [0, 1], outputRange: [14, 0] })
  return <Animated.View style={[style, { opacity: t, transform: [{ translateY }] }]}>{children}</Animated.View>
}

/** Butoanele și cardurile se „apasă” puțin sub deget (un arc scurt, pe firul nativ). */
export function usePressScale(pressed = 0.97) {
  const [scale] = useState(() => new Animated.Value(1))
  const to = (toValue: number) => Animated.spring(scale, { toValue, useNativeDriver: true, speed: 40, bounciness: 5 }).start()
  return {
    style: { transform: [{ scale }] },
    onPressIn: () => to(pressed),
    onPressOut: () => to(1),
  }
}

/** O bară de progres care se umple lin până la `value` (între 0 și 1); `marker`: o linie la acea fracție (cvorumul). */
export function Meter({
  value,
  color,
  track,
  height = 10,
  delay = 0,
  marker,
}: {
  value: number
  color?: ColorValue
  track?: ColorValue
  height?: number
  delay?: number
  marker?: number
}) {
  const styles = useStyles()
  const { colors } = useTheme()
  const reduced = useReducedMotion()
  const target = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0))
  const [t] = useState(() => new Animated.Value(0))
  // lățimea pistei, aflată la afișare: partea plină are lățimea întreagă și alunecă din stânga (pe firul
  // nativ, fără să redeseneze ecranul), iar pista o decupează
  const [width, setWidth] = useState(0)
  useEffect(() => {
    if (reduced) {
      t.setValue(target)
      return
    }
    const anim = Animated.timing(t, { toValue: target, duration: 700, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true })
    anim.start()
    return () => anim.stop()
  }, [t, target, delay, reduced])
  return (
    <View style={{ height }} accessible accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(target * 100) }}>
      <View
        style={[styles.track, { height, borderRadius: height / 2, backgroundColor: track ?? colors.line }]}
        onLayout={(ev) => setWidth(ev.nativeEvent.layout.width)}
      >
        {width > 0 && (
          <Animated.View
            style={{
              width,
              height: '100%',
              borderRadius: height / 2,
              backgroundColor: color ?? colors.accent,
              transform: [{ translateX: t.interpolate({ inputRange: [0, 1], outputRange: [-width, 0] }) }],
            }}
          />
        )}
      </View>
      {marker !== undefined && marker > 0 && marker < 1 && <View style={[styles.marker, { left: `${marker * 100}%` }]} />}
    </View>
  )
}

/** Un punct care pulsează: „deschis acum”. */
export function PulseDot({ color = '#fff', size = 8 }: { color?: ColorValue; size?: number }) {
  const reduced = useReducedMotion()
  const [t] = useState(() => new Animated.Value(1))
  useEffect(() => {
    if (reduced) return
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 0.25, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(t, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [t, reduced])
  return <Animated.View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, opacity: t }} />
}

const useStyles = makeStyles((colors) => ({
  track: { overflow: 'hidden' },
  marker: { position: 'absolute', top: -4, bottom: -4, width: 2, marginLeft: -1, borderRadius: 1, backgroundColor: colors.ink },
}))
