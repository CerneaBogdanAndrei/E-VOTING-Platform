// „Ai votat!”: bifa apare cu un mic salt, un cerc pornește din ea, iar confetti în culorile aplicației
// se împrăștie și cad; telefonul vibrează scurt. Cu „mai puține animații” cerut din setări, apare doar bifa.

import { useEffect, useState, type ReactNode } from 'react'
import { Animated, Easing, Platform, StyleSheet, Text, Vibration, View } from 'react-native'
import { colors } from '../../lib/theme'
import { useReducedMotion } from '../ui'

const CONFETTI_COLORS = [colors.accent, colors.ok, '#f5b700', '#e5484d', '#7c5cff', '#16b6d6']
const PIECES = 28

/** Un număr „aleator” între 0 și 1, mereu același pentru aceeași bucată (ecranul rămâne pur la randare). */
const noise = (i: number, k: number) => {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453
  return x - Math.floor(x)
}

const pieces = Array.from({ length: PIECES }, (_, i) => {
  const angle = (i / PIECES) * Math.PI * 2 + noise(i, 1) * 0.5
  const spread = 110 + noise(i, 2) * 90
  return {
    dx: Math.cos(angle) * spread,
    // urcă puțin (bifa e aproape de bara de sus a ecranului), apoi cade peste cardurile de dedesubt
    up: 25 + noise(i, 3) * 55,
    fall: 260 + noise(i, 4) * 180,
    spin: (noise(i, 5) > 0.5 ? 1 : -1) * (360 + noise(i, 6) * 540),
    duration: 1500 + noise(i, 7) * 900,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    w: 7 + noise(i, 8) * 4,
    h: noise(i, 9) > 0.35 ? 12 + noise(i, 10) * 5 : 8,
  }
})

export function VoteSuccess({ children }: { children?: ReactNode }) {
  const reduced = useReducedMotion()
  const [pop] = useState(() => new Animated.Value(0))
  const [ring] = useState(() => new Animated.Value(0))
  const [confetti] = useState(() => pieces.map(() => new Animated.Value(0)))

  useEffect(() => {
    if (Platform.OS !== 'web') Vibration.vibrate([0, 35, 90, 45])
  }, [])

  useEffect(() => {
    if (reduced) {
      pop.setValue(1)
      return
    }
    const anim = Animated.parallel([
      Animated.spring(pop, { toValue: 1, useNativeDriver: true, speed: 9, bounciness: 14 }),
      Animated.sequence([
        Animated.delay(120),
        Animated.loop(Animated.timing(ring, { toValue: 1, duration: 1300, easing: Easing.out(Easing.quad), useNativeDriver: true }), { iterations: 2 }),
      ]),
      Animated.stagger(
        12,
        confetti.map((v, i) => Animated.timing(v, { toValue: 1, duration: pieces[i].duration, delay: 140, easing: Easing.linear, useNativeDriver: true })),
      ),
    ])
    anim.start()
    return () => anim.stop()
  }, [reduced, pop, ring, confetti])

  return (
    <View style={styles.hero}>
      <View style={styles.badgeArea}>
        {!reduced && (
          <>
            <Animated.View
              pointerEvents="none"
              style={[
                styles.ring,
                {
                  opacity: ring.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
                  transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [1, 2] }) }],
                },
              ]}
            />
            {pieces.map((p, i) => {
              const t = confetti[i]
              return (
                <Animated.View
                  key={i}
                  pointerEvents="none"
                  style={[
                    styles.piece,
                    {
                      width: p.w,
                      height: p.h,
                      backgroundColor: p.color,
                      borderRadius: p.h === 8 ? 4 : 2,
                      opacity: t.interpolate({ inputRange: [0, 0.04, 0.75, 1], outputRange: [0, 1, 1, 0] }),
                      transform: [
                        { translateX: t.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, p.dx * 0.75, p.dx] }) },
                        { translateY: t.interpolate({ inputRange: [0, 0.28, 1], outputRange: [0, -p.up, p.fall] }) },
                        { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.spin}deg`] }) },
                      ],
                    },
                  ]}
                />
              )
            })}
          </>
        )}
        <Animated.View style={[styles.check, { opacity: pop.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }), transform: [{ scale: pop }] }]}>
          <Text style={styles.checkMark}>✓</Text>
        </Animated.View>
      </View>
      {children}
    </View>
  )
}

const BADGE = 84

const styles = StyleSheet.create({
  // deasupra cardurilor de dedesubt, ca bucățile de confetti să cadă peste ele
  hero: { alignItems: 'center', gap: 8, paddingVertical: 16, zIndex: 10 },
  badgeArea: { width: BADGE, height: BADGE, alignItems: 'center', justifyContent: 'center', zIndex: 1 },
  ring: { position: 'absolute', width: BADGE, height: BADGE, borderRadius: BADGE / 2, borderWidth: 3, borderColor: colors.ok },
  piece: { position: 'absolute' },
  check: {
    width: BADGE,
    height: BADGE,
    borderRadius: BADGE / 2,
    backgroundColor: colors.ok,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.ok,
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  checkMark: { fontSize: 42, color: '#fff', fontWeight: '800' },
})
