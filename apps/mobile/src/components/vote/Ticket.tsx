// Chitanța votului, desenată ca un bon: o foaie cu două crestături pe margini și o linie punctată între
// partea de sus (ce, când) și codul de urmărire. Forma spune ce e: dovada ta, de păstrat.

import type { ReactNode } from 'react'
import { Animated, Pressable, View } from 'react-native'
import { makeStyles, radius } from '../../lib/theme'
import { usePressScale } from '../ui'

const NOTCH = 22
const DASHES = 22

export function Ticket({ top, bottom, onPress, label }: { top: ReactNode; bottom: ReactNode; onPress?: () => void; label?: string }) {
  const styles = useStyles()
  const press = usePressScale(0.98)
  const body = (
    <>
      <View style={styles.part}>{top}</View>
      <View style={styles.tear}>
        <View style={[styles.notchClip, { left: -1 }]}>
          <View style={[styles.notch, { left: -NOTCH / 2 }]} />
        </View>
        <View style={styles.dashes}>
          {Array.from({ length: DASHES }, (_, i) => (
            <View key={i} style={styles.dash} />
          ))}
        </View>
        <View style={[styles.notchClip, { right: -1 }]}>
          <View style={[styles.notch, { right: -NOTCH / 2 }]} />
        </View>
      </View>
      <View style={styles.part}>{bottom}</View>
    </>
  )
  if (!onPress) return <View style={styles.ticket}>{body}</View>
  return (
    <Animated.View style={press.style}>
      <Pressable
        onPress={onPress}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={({ pressed }) => [styles.ticket, pressed && { opacity: 0.92 }]}
      >
        {body}
      </Pressable>
    </Animated.View>
  )
}

const useStyles = makeStyles((colors) => ({
  ticket: { backgroundColor: colors.surface, borderRadius: radius, borderWidth: 1, borderColor: colors.line },
  part: { paddingHorizontal: 18, paddingVertical: 16, gap: 6 },
  tear: { height: NOTCH, justifyContent: 'center' },
  dashes: { flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: 18 },
  dash: { width: 7, height: 1.5, borderRadius: 1, backgroundColor: colors.line2 },
  // jumătate de cerc, în culoarea hârtiei: crestătura care „taie” marginea foii
  notchClip: { position: 'absolute', top: 0, width: NOTCH / 2 + 1, height: NOTCH, overflow: 'hidden' },
  notch: {
    position: 'absolute',
    top: 0,
    width: NOTCH,
    height: NOTCH,
    borderRadius: NOTCH / 2,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.line,
  },
}))
